import assert from 'node:assert/strict';
import { test } from 'node:test';
import { insertClaimWithProposition, insertEvidenceWithRelation } from '../helpers/db.ts';
import { seedSource } from '../helpers/evaluation-fixture.ts';
import { withProjectServer } from '../helpers/project-server.ts';

test('a later look is recorded beside the source, and the evidence stays as it was read', async () => {
  await withProjectServer(async ({ server, projectId, base, open, submit }) => {
    const sourceId = seedSource(server.db, projectId, 'Release archive');
    const { claimId, propositionId } = insertClaimWithProposition(server.db, { projectId });
    insertEvidenceWithRelation(server.db, { projectId, propositionId, sourceId });
    const path = `${base}/sources/${sourceId}`;
    const page = await open(path);
    assert.match(page, /Nobody has recorded looking at it again/);
    assert.match(page, new RegExp(`claims/${claimId}`));

    const check = (fields: Record<string, string>) =>
      submit(path, `${path}/checks`, { checkedAt: '2026-12-02T10:00', reviewer: 'Ram', ...fields });
    const refused = await check({ outcome: 'CHANGED', note: '' });
    assert.equal(refused.status, 422);
    assert.match(refused.text, /value="CHANGED"\s+selected/);
    assert.equal((await check({ outcome: 'UNCHANGED', note: 'x' })).status, 422);
    assert.equal((await check({ outcome: 'MOVED', note: 'Redirects.' })).status, 422);
    assert.equal(
      (await check({ outcome: 'UNCHANGED', newUri: 'https://new.example/' })).status,
      422,
    );
    assert.equal(
      (await check({ outcome: 'UNCHANGED', checkedAt: '2999-01-01T00:00' })).status,
      422,
    );
    assert.equal(
      (await check({ outcome: 'MOVED', note: 'Redirects.', newUri: 'https://new.example/' }))
        .status,
      303,
    );

    const after = await open(path);
    assert.match(after, /The latest check found a change/);
    assert.match(after, /https:\/\/new\.example\//);
    assert.match(await open(`${base}/sources`), /Moved to another address/);
    assert.match(await open(`${base}/claims/${claimId}`), /A source of this evidence has changed/);

    assert.equal(
      (await check({ outcome: 'UNCHANGED', checkedAt: '2026-12-03T10:00' })).status,
      303,
    );
    assert.doesNotMatch(await open(path), /The latest check found a change/);
    assert.doesNotMatch(
      await open(`${base}/claims/${claimId}`),
      /A source of this evidence has changed/,
    );
  });
});

test('the list can be narrowed to sources due another look', async () => {
  await withProjectServer(async ({ server, projectId, base, open }) => {
    seedSource(server.db, projectId, 'Some source');
    assert.match(await open(`${base}/sources?review=due&days=365`), /0 of 1/);
    assert.doesNotMatch(await open(`${base}/sources?review=due&days=365`), /Some source/);
    assert.match(await open(`${base}/sources?days=nonsense`), /180 days/);
    assert.equal((await fetch(`${server.url}${base}/sources/src_none`)).status, 404);
  });
});

test('one article recorded twice is pointed out where it would count twice', async () => {
  await withProjectServer(async ({ server, projectId, base, open }) => {
    const { claimId, propositionId } = insertClaimWithProposition(server.db, { projectId });
    const first = seedSource(server.db, projectId, 'Announcement', 'https://a.example/post');
    const second = seedSource(
      server.db,
      projectId,
      'Same announcement',
      'https://a.example/post#x',
    );
    const other = seedSource(server.db, projectId, 'Unrelated', 'https://b.example/');
    insertEvidenceWithRelation(server.db, { projectId, propositionId, sourceId: first });
    const relation = { projectId, propositionId, evidenceId: 'evd_2', relationshipId: 'rel_2' };
    insertEvidenceWithRelation(server.db, { ...relation, sourceId: other, excerpt: 'Short.' });
    assert.doesNotMatch(await open(`${base}/claims/${claimId}`), /counted twice/);

    insertEvidenceWithRelation(server.db, {
      ...relation,
      evidenceId: 'evd_3',
      relationshipId: 'rel_3',
      sourceId: second,
    });
    const claim = await open(`${base}/claims/${claimId}`);
    assert.match(claim, /One source may be counted twice here/);
    assert.match(claim, /has the same address/);
    assert.match(await open(`${base}/sources/${first}`), /Possibly the same source/);
    assert.doesNotMatch(await open(`${base}/sources/${other}`), /Possibly the same source/);
  });
});

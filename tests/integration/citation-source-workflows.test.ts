import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedQuerySet, seedRun, seedSource } from '../helpers/evaluation-fixture.ts';
import { withProjectServer, type ProjectServer } from '../helpers/project-server.ts';

function seed({ server, projectId }: ProjectServer) {
  const set = seedQuerySet(server.db, projectId, ['What is it?', 'Who made it?']);
  return seedRun(server.db, projectId, set, [
    { citations: ['https://example.com/a?utm_source=chat', 'https://other.example/b'] },
    { citations: ['https://www.example.com/a'] },
  ]);
}

test('citations of one page are linked to a source in one step, then withdrawn', async () => {
  await withProjectServer(async (app) => {
    const { server, projectId, base, open, submit } = app;
    assert.match(await open(`${base}/citations`), /No citations captured yet/);
    seed(app);
    const sourceId = seedSource(server.db, projectId, 'The artifact', 'https://example.com/a');
    const list = await open(`${base}/citations`);
    assert.match(list, /3 citations of 2 pages;\s+2 pages not fully linked/);
    const id = /citations\/(cit_[^"]+)"\s*>https:\/\/example\.com\/a</.exec(list)?.[1];
    assert.ok(id, 'the most cited page is listed under its normalised address');

    const path = `${base}/citations/${id}`;
    assert.match(await open(path), /The artifact \(same address\)/);
    const linked = await submit(path, `${path}/link`, {
      sourceId,
      basis: 'SAME_DOCUMENT',
      note: '',
    });
    assert.equal(linked.status, 303, linked.text.slice(0, 400));
    const after = await open(linked.location);
    assert.match(after, /Every citation of this page is linked/);
    assert.match(await open(`${base}/citations?show=unlinked`), /other\.example\/b/);

    const withdraw = /action="([^"]+\/withdraw)"/.exec(after)?.[1] ?? '';
    const refused = await submit(path, withdraw, { reason: 'x' });
    assert.equal(refused.status, 422);
    const withdrawn = await submit(path, withdraw, { reason: 'It was the 2024 edition.' });
    assert.equal(withdrawn.status, 303);
    assert.match(await open(path), /applies to 1 unlinked citation/);
  });
});

test('claiming a matching address that does not match is refused, and a judgement needs a reason', async () => {
  await withProjectServer(async (app) => {
    const { server, projectId, base, submit } = app;
    const run = seed(app);
    const sourceId = seedSource(server.db, projectId, 'Elsewhere', 'https://example.com/other');
    const path = `${base}/citations/${run.citationIds[0] ?? ''}`;
    for (const [fields, message] of [
      [{ sourceId, basis: 'SAME_DOCUMENT', note: '' }, /The addresses differ/],
      [{ sourceId, basis: 'REVIEWER_JUDGEMENT', note: '' }, /Say why you judged/],
      [{ sourceId: 'src_nope', basis: 'SAME_DOCUMENT', note: '' }, /Choose a source from this/],
    ] as const) {
      const result = await submit(path, `${path}/link`, fields);
      assert.equal(result.status, 422);
      assert.match(result.text, message);
    }
    const judged = await submit(path, `${path}/link`, {
      sourceId,
      basis: 'REVIEWER_JUDGEMENT',
      note: 'A mirror of the same release notes.',
    });
    assert.equal(judged.status, 303);
  });
});

test('an unrecorded page can be carried into the source form', async () => {
  await withProjectServer(async (app) => {
    const { base, open } = app;
    const run = seed(app);
    const page = await open(`${base}/citations/${run.citationIds[1] ?? ''}`);
    const href = /href="([^"]*sources\/new\?[^"]+)"/.exec(page)?.[1]?.replaceAll('&amp;', '&');
    assert.ok(href);
    assert.match(await open(href), /value="https:\/\/other\.example\/b"/);
    await open(`${base}/citations/cit_missing`, 404);
  });
});

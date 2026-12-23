import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDispute } from '../../src/persistence/repositories/disputes.ts';
import { SEARCH_KINDS, searchProject } from '../../src/persistence/repositories/search.ts';
import { voidObservation } from '../../src/persistence/repositories/runs.ts';
import { insertClaimWithProposition, insertProject } from '../helpers/db.ts';
import { seedQuerySet, seedRun, seedSource } from '../helpers/evaluation-fixture.ts';
import { CONTEXT, withProjectServer } from '../helpers/project-server.ts';

test('words are found across records, and each result opens its page', async () => {
  await withProjectServer(async ({ server, projectId, base, open }) => {
    const { db } = server;
    seedSource(db, projectId, 'École zebra notes', 'https://zebra.example/a');
    const { claimId } = insertClaimWithProposition(db, { projectId });
    const run = seedRun(db, projectId, seedQuerySet(db, projectId, ['What is a zebra?']), [
      { text: 'A zebra is <striped>.', citations: ['https://zebra.example/b'] },
    ]);
    createDispute(
      db,
      projectId,
      {
        subjectType: 'CLAIM',
        subjectId: claimId,
        challengedStatement: 'The zebra claim.',
        grounds: 'It is a horse.',
        supportingMaterial: null,
        origin: 'OPERATOR',
        receivedAt: '2026-12-01',
      },
      CONTEXT,
    );
    const page = await open(`${base}/search?q=ZEBRA`);
    for (const heading of ['Sources', 'Questions', 'Captured answers', 'Citations', 'Disputes']) {
      assert.match(page, new RegExp(`<h2>${heading} \\(1\\)</h2>`), heading);
    }
    assert.match(page, /5 matches for “ZEBRA”/);
    assert.match(page, /<mark>zebra<\/mark> is &lt;striped&gt;/);
    for (const [, href] of page.matchAll(/<li>\s*<a href="([^"]+)"/g)) {
      if (href?.includes('/projects/')) await open(href.replaceAll('&amp;', '&'));
    }
    assert.match(await open(`${base}/search?q=ecole%20zebra`), /1 match for/);

    voidObservation(
      db,
      projectId,
      run.runId,
      run.observationIds[0] ?? '',
      { reason: 'Wrong tab.', reviewer: 'Ram' },
      CONTEXT,
    );
    const after = await open(`${base}/search?q=striped`);
    assert.match(after, /No matches/);
    assert.match(after, /withdrawn answers and cancelled runs are not\s+searched/);
  });
});

test('an empty search shows the form only, and markup in the query is text', async () => {
  await withProjectServer(async ({ base, open }) => {
    assert.doesNotMatch(await open(`${base}/search`), /match/);
    assert.doesNotMatch(await open(`${base}/search?q=%20%20`), /No matches/);
    assert.doesNotMatch(await open(`${base}/search?q=%3Cscript%3Ex%3C/script%3E`), /<script/);
    await open(`${base}/search?q=${'x'.repeat(5000)}`);
  });
});

test('every kind can be read, results stay in the project, and long lists are cut with a count', async () => {
  await withProjectServer(async ({ server, projectId, base, open }) => {
    insertProject(server.db, { id: 'prj_other', name: 'Other' });
    seedSource(server.db, 'prj_other', 'Unicorn elsewhere');
    for (let index = 0; index < 25; index += 1) {
      seedSource(server.db, projectId, `Unicorn ${String(index)}`);
    }
    const groups = searchProject(server.db, projectId, 'unicorn', 20);
    assert.deepEqual(
      groups.map((group) => [group.kind, group.total, group.results.length]),
      [['SOURCE', 25, 20]],
    );
    assert.match(await open(`${base}/search?q=unicorn`), /Showing the newest 20/);
    assert.equal(SEARCH_KINDS.length, 15);
  });
});

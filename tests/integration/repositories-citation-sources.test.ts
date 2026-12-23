import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportProject } from '../../src/app/reportingService.ts';
import { countAuditEvents } from '../../src/persistence/audit.ts';
import { closeDatabase } from '../../src/persistence/db.ts';
import {
  linkCitationsToSource,
  listCitationSourceLinks,
  listProjectCitations,
  withdrawCitationSourceLink,
} from '../../src/persistence/repositories/citationSources.ts';
import { cancelRun, voidCitation } from '../../src/persistence/repositories/runs.ts';
import { createTestDatabase, insertProject, TEST_ACTOR, TEST_TIME } from '../helpers/db.ts';
import { seedQuerySet, seedRun, seedSource } from '../helpers/evaluation-fixture.ts';

const context = { actor: TEST_ACTOR, at: TEST_TIME };

function setup(finalize = false) {
  const db = createTestDatabase();
  insertProject(db);
  const set = seedQuerySet(db, 'prj_1');
  const run = seedRun(
    db,
    'prj_1',
    set,
    [{ citations: ['https://example.com/a', 'https://example.com/a?utm_source=x'] }],
    { finalize },
  );
  const sourceId = seedSource(db, 'prj_1', 'Artifact', 'https://example.com/a');
  const link = (citationIds: readonly string[], source = sourceId) =>
    linkCitationsToSource(
      db,
      'prj_1',
      { citationIds, sourceId: source, basis: 'SAME_DOCUMENT', note: null, reviewer: 'Ram' },
      context,
    );
  return { db, set, run, sourceId, link };
}

test('citations are linked together, withdrawn with a reason, and can be linked again', () => {
  const { db, run, sourceId, link } = setup(true);
  try {
    const [first] = link(run.citationIds);
    assert.ok(first);
    assert.deepEqual(
      listProjectCitations(db, 'prj_1').map((entry) => entry.sourceId),
      [sourceId, sourceId],
      'a finalized run can still be reviewed',
    );
    assert.throws(() => link([run.citationIds[0] ?? '']), /already linked/);
    withdrawCitationSourceLink(db, 'prj_1', first.id, 'Different edition.', context);
    assert.throws(
      () => withdrawCitationSourceLink(db, 'prj_1', first.id, 'Again.', context),
      /already been withdrawn/,
    );
    link([first.citationId]);
    const history = listCitationSourceLinks(db, 'prj_1');
    assert.equal(history.length, 3);
    assert.equal(history[0]?.withdrawnReason, 'Different edition.');
    assert.deepEqual(exportProject(db, 'prj_1', TEST_TIME)['citationSourceLinks'], history);
  } finally {
    closeDatabase(db);
  }
});

test('one unusable citation refuses the whole batch and leaves no audit event', () => {
  const { db, run, link } = setup();
  try {
    const before = countAuditEvents(db, 'prj_1');
    assert.throws(() => link([run.citationIds[0] ?? '', 'cit_missing']), /Citation not found/);
    assert.equal(listCitationSourceLinks(db, 'prj_1').length, 0);
    assert.equal(countAuditEvents(db, 'prj_1'), before);
  } finally {
    closeDatabase(db);
  }
});

test('withdrawn citations and cancelled runs are not listed', () => {
  const { db, set, run, link } = setup();
  try {
    voidCitation(
      db,
      'prj_1',
      run.runId,
      run.observationIds[0] ?? '',
      run.citationIds[1] ?? '',
      { reason: 'Captured twice.', reviewer: 'Ram' },
      context,
    );
    const cancelled = seedRun(db, 'prj_1', set, [{ citations: ['https://example.com/z'] }]);
    cancelRun(
      db,
      'prj_1',
      cancelled.runId,
      { reason: 'Wrong provider.', reviewer: 'Ram' },
      context,
    );
    assert.deepEqual(
      listProjectCitations(db, 'prj_1').map((entry) => entry.id),
      [run.citationIds[0]],
    );
    assert.throws(() => link([run.citationIds[1] ?? '']), /Citation not found/);
  } finally {
    closeDatabase(db);
  }
});

test('the database refuses a cross-project link, an edit, and an unexplained judgement', () => {
  const { db, run, link } = setup();
  try {
    insertProject(db, { id: 'prj_2', name: 'Other' });
    const foreign = seedSource(db, 'prj_2', 'Elsewhere');
    assert.throws(() => link([run.citationIds[0] ?? ''], foreign), /Source not found/);
    const insert = db.prepare(
      `INSERT INTO citation_source_links
        (id, project_id, citation_id, source_id, basis, note, reviewer, created_at)
       VALUES ('csl_x', 'prj_1', ?, ?, ?, NULL, 'Ram', ?)`,
    );
    assert.throws(
      () => insert.run(run.citationIds[0] ?? '', foreign, 'SAME_DOCUMENT', TEST_TIME),
      /same project/,
    );
    const { sourceId } = link([run.citationIds[0] ?? ''])[0] ?? { sourceId: '' };
    assert.throws(
      () => insert.run(run.citationIds[1] ?? '', sourceId, 'REVIEWER_JUDGEMENT', TEST_TIME),
      /CHECK/,
    );
    assert.throws(
      () => db.exec("UPDATE citation_source_links SET note = 'changed'"),
      /immutable except one withdrawal/,
    );
  } finally {
    closeDatabase(db);
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportProject } from '../../src/app/reportingService.ts';
import type { SourceCheckOutcome } from '../../src/core/sourceReview.ts';
import { closeDatabase } from '../../src/persistence/db.ts';
import {
  latestSourceChecks,
  listSourceChecks,
  listSourceUses,
  recordSourceCheck,
} from '../../src/persistence/repositories/sourceChecks.ts';
import {
  createTestDatabase,
  insertClaimWithProposition,
  insertEvidenceWithRelation,
  insertProject,
  insertSource,
  TEST_ACTOR,
  TEST_TIME,
} from '../helpers/db.ts';

const context = { actor: TEST_ACTOR, at: TEST_TIME };

function setup() {
  const db = createTestDatabase();
  insertProject(db);
  insertClaimWithProposition(db);
  insertSource(db);
  insertEvidenceWithRelation(db);
  const check = (
    outcome: SourceCheckOutcome,
    checkedAt = TEST_TIME,
    extra: { note?: string | null; newUri?: string | null } = {},
  ) =>
    recordSourceCheck(
      db,
      'prj_1',
      'src_1',
      { outcome, note: 'Looked.', newUri: null, checkedAt, reviewer: 'Ram', ...extra },
      context,
    );
  return { db, check };
}

test('checks accumulate, the latest look wins whatever order they were entered in', () => {
  const { db, check } = setup();
  try {
    check('CHANGED', '2026-10-20T00:00:00.000Z');
    check('UNCHANGED', '2026-10-01T00:00:00.000Z', { note: null });
    assert.equal(latestSourceChecks(db, 'prj_1').get('src_1')?.outcome, 'CHANGED');
    assert.equal(listSourceChecks(db, 'prj_1').length, 2);
    assert.equal((exportProject(db, 'prj_1', TEST_TIME)['sourceChecks'] as unknown[]).length, 2);
  } finally {
    closeDatabase(db);
  }
});

test('a check changes neither the source nor any evidence resting on it', () => {
  const { db, check } = setup();
  try {
    const state = () =>
      JSON.stringify([
        db.prepare('SELECT * FROM sources').all(),
        db.prepare('SELECT * FROM evidence_relationships').all(),
      ]);
    const before = state();
    check('UNAVAILABLE');
    assert.equal(state(), before);
    assert.deepEqual(
      listSourceUses(db, 'prj_1', 'src_1').map((use) => use.claimId),
      ['clm_1'],
    );
  } finally {
    closeDatabase(db);
  }
});

test('the database refuses an unexplained finding, a move without an address, and an edit', () => {
  const { db, check } = setup();
  try {
    assert.throws(() => check('CHANGED', TEST_TIME, { note: null }), /CHECK/);
    assert.throws(() => check('MOVED'), /CHECK/);
    assert.throws(() => check('UNCHANGED', TEST_TIME, { newUri: 'https://a.example/' }), /CHECK/);
    check('MOVED', TEST_TIME, { newUri: 'https://a.example/' });
    assert.throws(
      () => db.exec("UPDATE source_checks SET outcome = 'UNCHANGED'"),
      /cannot be edited/,
    );
    insertProject(db, { id: 'prj_2', name: 'Other' });
    assert.throws(
      () =>
        recordSourceCheck(
          db,
          'prj_2',
          'src_1',
          { outcome: 'UNCHANGED', note: null, newUri: null, checkedAt: TEST_TIME, reviewer: 'R' },
          context,
        ),
      /Source not found/,
    );
  } finally {
    closeDatabase(db);
  }
});

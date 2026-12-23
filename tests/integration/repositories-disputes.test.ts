import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DISPUTE_STATUSES } from '../../src/core/disputes.ts';
import type { DisputeStatus, DisputeSubjectType } from '../../src/core/disputes.ts';
import { exportProject } from '../../src/app/reportingService.ts';
import { closeDatabase } from '../../src/persistence/db.ts';
import {
  createDispute,
  getDispute,
  getDisputeSubject,
  listSubjectDisputes,
  recordDisputeEvent,
} from '../../src/persistence/repositories/disputes.ts';
import {
  createTestDatabase,
  insertClaimWithProposition,
  insertProject,
  TEST_ACTOR,
  TEST_TIME,
} from '../helpers/db.ts';

const context = { actor: TEST_ACTOR, at: TEST_TIME };

function setup() {
  const db = createTestDatabase();
  insertProject(db);
  insertClaimWithProposition(db);
  const raise = (subjectId = 'clm_1', subjectType: DisputeSubjectType = 'CLAIM') =>
    createDispute(
      db,
      'prj_1',
      {
        subjectType,
        subjectId,
        challengedStatement: 'Ram built it alone.',
        grounds: 'Two people committed to it.',
        supportingMaterial: null,
        origin: 'CONTRIBUTOR',
        receivedAt: TEST_TIME,
      },
      context,
    );
  const move = (id: string, status: DisputeStatus, extra: Record<string, string | null> = {}) =>
    recordDisputeEvent(
      db,
      'prj_1',
      id,
      {
        status,
        rationale: 'Read the commit log.',
        evidenceConsidered: 'The commit log.',
        conflictStatement: 'None.',
        reviewer: 'Ram',
        ...extra,
      },
      context,
    );
  return { db, raise, move };
}

test('a dispute keeps the record as it was, then collects its history to a decision and an appeal', () => {
  const { db, raise, move } = setup();
  try {
    const dispute = raise();
    assert.equal(dispute.referenceNumber, 1);
    assert.equal(dispute.subjectRevisionId, 'rev_1');
    assert.equal(dispute.subjectLabel, getDisputeSubject(db, 'prj_1', 'CLAIM', 'clm_1')?.label);
    move(dispute.id, 'UNDER_REVIEW');
    move(dispute.id, 'NOT_UPHELD');
    const appealed = move(dispute.id, 'UNDER_REVIEW', { rationale: 'New evidence supplied.' });
    assert.deepEqual(
      appealed.events.map((event) => event.status),
      ['OPEN', 'UNDER_REVIEW', 'NOT_UPHELD', 'UNDER_REVIEW'],
    );
    assert.equal(appealed.status, 'UNDER_REVIEW');
    assert.equal(raise().referenceNumber, 2);
    assert.equal(listSubjectDisputes(db, 'prj_1', 'CLAIM', 'clm_1').length, 2);
    assert.equal((exportProject(db, 'prj_1', TEST_TIME)['disputes'] as unknown[]).length, 2);
    // Recording a challenge is not agreeing with it.
    assert.equal(db.prepare('SELECT status FROM claims').get()?.['status'], 'UNDER_REVIEW');
  } finally {
    closeDatabase(db);
  }
});

test('the database enforces the same transitions as the code', () => {
  const { db, raise, move } = setup();
  try {
    for (const from of DISPUTE_STATUSES) {
      for (const to of DISPUTE_STATUSES) {
        const { id } = raise();
        if (from !== 'OPEN') move(id, 'UNDER_REVIEW');
        if (from !== 'OPEN' && from !== 'UNDER_REVIEW') move(id, from);
        const sequence = (getDispute(db, 'prj_1', id)?.events.length ?? 0) + 1;
        const direct = (): void => {
          db.exec('SAVEPOINT direct');
          try {
            db.prepare(
              `INSERT INTO dispute_events (id, project_id, dispute_id, sequence, status, rationale,
                 evidence_considered, conflict_statement, reviewer, created_at)
               VALUES ('x', 'prj_1', ?, ?, ?, 'Because.', 'Log.', 'None.', 'Ram', ?)`,
            ).run(id, sequence, to, TEST_TIME);
          } finally {
            db.exec('ROLLBACK TO direct; RELEASE direct');
          }
        };
        const outcome = (work: () => unknown): boolean => {
          try {
            work();
            return true;
          } catch {
            return false;
          }
        };
        assert.equal(
          outcome(direct),
          outcome(() => move(id, to)),
          `${from} → ${to}`,
        );
      }
    }
  } finally {
    closeDatabase(db);
  }
});

test('a decision needs evidence and a conflict statement; history cannot be edited', () => {
  const { db, raise, move } = setup();
  try {
    const { id } = raise();
    move(id, 'UNDER_REVIEW', { conflictStatement: null, evidenceConsidered: null });
    assert.throws(() => move(id, 'UPHELD', { conflictStatement: null }), /conflict-of-interest/);
    assert.throws(() => move(id, 'UPHELD', { evidenceConsidered: null }), /evidence considered/);
    assert.throws(() => db.exec("UPDATE disputes SET grounds = 'none'"), /cannot be edited/);
    assert.throws(() => db.exec("UPDATE dispute_events SET rationale = 'xxx'"), /cannot be edited/);
  } finally {
    closeDatabase(db);
  }
});

test('a record that is missing or belongs to another project cannot be challenged', () => {
  const { db, raise } = setup();
  try {
    insertProject(db, { id: 'prj_2', name: 'Other' });
    insertClaimWithProposition(db, {
      projectId: 'prj_2',
      claimId: 'clm_2',
      revisionId: 'rev_2',
      propositionId: 'prp_2',
    });
    assert.throws(() => raise('clm_2'), /not found/);
    for (const type of ['ACHIEVEMENT', 'SOURCE', 'RUN', 'FINDING', 'REPORT'] as const) {
      assert.throws(() => raise('missing', type), /not found/, type);
    }
  } finally {
    closeDatabase(db);
  }
});

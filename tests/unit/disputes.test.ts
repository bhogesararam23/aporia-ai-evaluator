import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canTransitionDispute,
  DISPUTE_ORIGIN_LABELS,
  DISPUTE_ORIGINS,
  DISPUTE_STATUS_DESCRIPTIONS,
  DISPUTE_STATUS_LABELS,
  DISPUTE_STATUSES,
  DISPUTE_SUBJECT_LABELS,
  DISPUTE_SUBJECT_TYPES,
  isDisputeDecision,
  isUnresolvedDispute,
} from '../../src/core/disputes.ts';

test('no decision can be recorded without a review', () => {
  for (const status of DISPUTE_STATUSES.filter(isDisputeDecision)) {
    for (const from of DISPUTE_STATUSES) {
      assert.equal(
        canTransitionDispute(from, status),
        from === 'UNDER_REVIEW',
        `${from} → ${status}`,
      );
    }
  }
});

test('every closed dispute can be appealed, and only by going back to review', () => {
  for (const status of DISPUTE_STATUSES.filter((entry) => !isUnresolvedDispute(entry))) {
    assert.deepEqual(
      DISPUTE_STATUSES.filter((to) => canTransitionDispute(status, to)),
      ['UNDER_REVIEW'],
    );
  }
});

test('nothing returns to "received", and no status leads to itself', () => {
  for (const from of DISPUTE_STATUSES) {
    assert.equal(canTransitionDispute(from, 'OPEN'), false);
    assert.equal(canTransitionDispute(from, from), false);
  }
});

test('a rejected challenge is not described as proof that the record is right', () => {
  assert.match(DISPUTE_STATUS_DESCRIPTIONS.NOT_UPHELD, /does not prove the record is right/);
});

test('every value has a label', () => {
  for (const value of DISPUTE_STATUSES) assert.ok(DISPUTE_STATUS_LABELS[value]);
  for (const value of DISPUTE_ORIGINS) assert.ok(DISPUTE_ORIGIN_LABELS[value]);
  for (const value of DISPUTE_SUBJECT_TYPES) assert.ok(DISPUTE_SUBJECT_LABELS[value]);
});

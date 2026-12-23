import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  needsAttention,
  parseReviewInterval,
  SOURCE_CHECK_OUTCOME_LABELS,
  SOURCE_CHECK_OUTCOMES,
  sourceStanding,
} from '../../src/core/sourceReview.ts';

const NOW = '2026-12-23T12:00:00.000Z';
const standing = (
  retrievedAt: string,
  latestCheck: Parameters<typeof sourceStanding>[0]['latestCheck'] = null,
) => sourceStanding({ retrievedAt, latestCheck, now: NOW, intervalDays: 30 });

test('a source is due once the interval has passed since anyone last looked', () => {
  assert.equal(standing('2026-11-24T12:00:00.000Z').due, false);
  assert.equal(standing('2026-11-23T12:00:00.000Z').due, true);
  const checked = standing('2020-01-01T00:00:00.000Z', {
    checkedAt: '2026-12-20T12:00:00.000Z',
    outcome: 'UNCHANGED',
  });
  assert.equal(checked.due, false);
  assert.equal(checked.daysSinceSeen, 3);
});

test('a check dated before the retrieval does not make a source look older', () => {
  const result = standing('2026-12-22T12:00:00.000Z', {
    checkedAt: '2020-01-01T00:00:00.000Z',
    outcome: 'INCONCLUSIVE',
  });
  assert.equal(result.lastSeenAt, '2026-12-22T12:00:00.000Z');
});

test('a retrieval dated ahead of the clock is not a negative age', () => {
  assert.equal(standing('2027-01-01T00:00:00.000Z').daysSinceSeen, 0);
});

test('a change, a move or a failure to open needs attention; not knowing does not', () => {
  assert.deepEqual(SOURCE_CHECK_OUTCOMES.filter(needsAttention), [
    'CHANGED',
    'MOVED',
    'UNAVAILABLE',
  ]);
  assert.equal(needsAttention(null), false);
  for (const outcome of SOURCE_CHECK_OUTCOMES) assert.ok(SOURCE_CHECK_OUTCOME_LABELS[outcome]);
});

test('only an offered interval is accepted', () => {
  assert.equal(parseReviewInterval('90'), 90);
  for (const raw of [null, '', '0', '-30', '31', 'x']) assert.equal(parseReviewInterval(raw), 180);
});

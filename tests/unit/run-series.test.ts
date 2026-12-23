import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupComparableRuns, repeatPattern, type SeriesRun } from '../../src/core/runSeries.ts';

function run(id: string, captureFrom: string, overrides: Partial<SeriesRun> = {}): SeriesRun {
  return {
    id,
    captureFrom,
    querySetId: 'qst_1',
    providerLabel: 'Example assistant',
    modelLabel: null,
    interfaceLabel: 'Web',
    groundingMode: 'UNKNOWN',
    locale: 'en',
    region: null,
    conditions: 'Signed out.',
    ...overrides,
  };
}

const ids = (runs: readonly SeriesRun[]) =>
  groupComparableRuns(runs).map((series) => series.runs.map((entry) => entry.id));

test('comparable runs share a series in capture order, whatever order they arrive in', () => {
  assert.deepEqual(ids([run('c', '2026-03'), run('a', '2026-01'), run('b', '2026-02')]), [
    ['a', 'b', 'c'],
  ]);
});

test('any recorded difference in configuration starts another series', () => {
  for (const difference of [
    { querySetId: 'qst_2' },
    { providerLabel: 'Other' },
    { modelLabel: 'v2' },
    { interfaceLabel: 'API' },
    { groundingMode: 'SEARCH_GROUNDED' },
    { locale: 'fr' },
    { region: 'IN' },
    { conditions: 'Signed in.' },
  ]) {
    assert.deepEqual(
      ids([run('a', '2026-01'), run('b', '2026-02', difference)]),
      [['b'], ['a']],
      JSON.stringify(difference),
    );
  }
});

test('the series captured most recently comes first, and every run appears once', () => {
  const runs = [
    run('a', '2026-01'),
    run('b', '2026-02', { locale: 'fr' }),
    run('c', '2026-03'),
    run('d', '2026-04', { locale: 'fr' }),
  ];
  assert.deepEqual(ids(runs), [
    ['b', 'd'],
    ['a', 'c'],
  ]);
  assert.deepEqual(ids([]), []);
});

test('the pattern of labels describes repetition without inventing a direction', () => {
  assert.equal(repeatPattern([]), 'TOO_FEW');
  assert.equal(repeatPattern([['MENTIONED'], null, []]), 'TOO_FEW', 'a gap is not a change');
  assert.equal(repeatPattern([['MENTIONED'], null, ['MENTIONED']]), 'SAME');
  assert.equal(repeatPattern([['NOT_MENTIONED'], ['MENTIONED'], ['MENTIONED']]), 'SWITCHED_ONCE');
  assert.equal(repeatPattern([['MENTIONED'], ['NOT_MENTIONED'], ['MENTIONED']]), 'VARIED');
  assert.equal(
    repeatPattern([['MENTIONED', 'NOT_MENTIONED'], ['MENTIONED']]),
    'VARIED',
    'one run that disagrees with itself has no single label',
  );
});

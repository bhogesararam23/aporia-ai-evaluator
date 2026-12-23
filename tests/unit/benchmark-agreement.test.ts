import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nominalAgreement, reviewerAgreement } from '../../src/benchmark/agreement.ts';
import { planCollection, wilsonInterval } from '../../src/benchmark/collection.ts';
import type { BenchmarkReviewerLabel } from '../../src/benchmark/types.ts';
import { fixtureCase, FIXTURE_SUBJECTS, labelFor } from '../helpers/benchmark-fixtures.ts';

const near = (actual: number | null | undefined, expected: number, digits = 3): void => {
  assert.equal(actual?.toFixed(digits), expected.toFixed(digits));
};

test('alpha matches the worked example published with the method', () => {
  // Krippendorff, "Computing Krippendorff's Alpha-Reliability" (2011): four coders, twelve units, gaps. Nominal 0.743.
  const coders = ['123321412...', '1233224125.3', '.3332342251.', '12332441251.'];
  const units = Array.from({ length: 12 }, (_, unit) =>
    coders.map((coder) => coder[unit] ?? '.').filter((label) => label !== '.'),
  );
  const result = nominalAgreement(units);
  near(result.alpha, 0.743);
  assert.equal(result.items, 11);
  assert.equal(result.labels, 40);
});

test('high raw agreement on a one-sided label is reported as little more than chance', () => {
  const units = [...Array.from({ length: 18 }, () => ['A', 'A']), ['A', 'B'], ['B', 'A']];
  const result = nominalAgreement(units);
  near(result.pairAgreement, 0.9);
  assert.ok((result.alpha ?? 1) < 0.01, String(result.alpha));
});

test('a figure that cannot be computed says why instead of becoming a number', () => {
  assert.deepEqual(
    [nominalAgreement([]), nominalAgreement([['A'], ['B']])].map((entry) => entry.alphaWithheld),
    ['NO_SHARED_ITEMS', 'NO_SHARED_ITEMS'],
  );
  const single = nominalAgreement([
    ['A', 'A'],
    ['A', 'A'],
  ]);
  assert.equal(single.alpha, null);
  assert.equal(single.pairAgreement, 1);
  assert.equal(single.alphaWithheld, 'ONLY_ONE_LABEL_USED');
  near(
    nominalAgreement([
      ['A', 'A'],
      ['B', 'B'],
    ]).alpha,
    1,
  );
});

const fidelity = (labels: readonly (readonly [string, string])[]): BenchmarkReviewerLabel[] =>
  labels.map(([reviewer, label]) => labelFor(reviewer, 'ANSWER_FIDELITY', 'st1', label));

test('the report counts what it leaves out, and one person under two spellings is one reviewer', () => {
  const report = reviewerAgreement([
    fixtureCase({
      id: 'a',
      reviewerLabels: fidelity([
        ['dana', 'ACCURATE'],
        ['lee', 'INACCURATE'],
      ]),
    }),
    fixtureCase({
      id: 'b',
      reviewerLabels: fidelity([
        ['dana', 'ACCURATE'],
        [' Dana ', 'ACCURATE'],
      ]),
    }),
    fixtureCase({
      id: 'c',
      reviewerLabels: fidelity([
        ['dana', 'ACCURATE'],
        ['dana', 'INACCURATE'],
        ['lee', 'ACCURATE'],
      ]),
    }),
    fixtureCase({ id: 'd' }),
  ]);
  const row = report.dimensions.find((entry) => entry.dimension === 'ANSWER_FIDELITY');
  assert.deepEqual(
    [row?.subjects, row?.items, row?.oneReviewer, row?.selfContradicting, row?.unlabelled],
    [4, 1, 1, 1, 1],
  );
  assert.deepEqual(row?.confusions, [{ left: 'ACCURATE', right: 'INACCURATE', count: 1 }]);
  assert.deepEqual(report.reviewers, ['dana', 'lee']);
  assert.match(report.notes.join(' '), /not accuracy/);
});

test('the interval matches published values and stays inside 0 and 1', () => {
  near(wilsonInterval(8, 10)?.low, 0.49);
  near(wilsonInterval(8, 10)?.high, 0.943);
  near(wilsonInterval(5, 10)?.low, 0.237);
  assert.equal(wilsonInterval(0, 10)?.low, 0);
  assert.equal(wilsonInterval(10, 10)?.high, 1);
  assert.equal(wilsonInterval(0, 0), null);
});

test('the plan separates new cases from unfinished ones and counts the reviews left', () => {
  const both = (label: string) =>
    FIXTURE_SUBJECTS.flatMap((subject) =>
      ['dana', 'lee'].map((reviewer) =>
        labelFor(reviewer, subject.dimension, subject.subjectId, label),
      ),
    );
  const plan = planCollection(
    [
      fixtureCase({ id: 'done', reviewerLabels: both('NOT_ASSESSABLE') }),
      fixtureCase({ id: 'one-review', reviewerLabels: fidelity([['dana', 'NOT_ASSESSABLE']]) }),
      fixtureCase({
        id: 'private',
        authorizedForStorage: false,
        reviewerLabels: both('NOT_ASSESSABLE'),
      }),
    ],
    5,
  );
  const row = plan.strata.find((entry) => entry.stratum === 'REFUSAL_NOT_A_DENIAL');
  assert.deepEqual(row, {
    stratum: 'REFUSAL_NOT_A_DENIAL',
    ready: 1,
    inProgress: 2,
    toCollect: 2,
  });
  assert.equal(plan.totals.toCollect, 17 * 5 + 2);
  // Three items without any review need two each, and one item needs a second.
  assert.equal(plan.work.find((entry) => entry.caseId === 'one-review')?.reviewsNeeded, 7);
  assert.equal(plan.work.find((entry) => entry.caseId === 'private')?.authorisationNeeded, true);
  near(plan.precision.allCorrectLow, 0.566);
});

test('an empty corpus needs everything, and a target below one is refused', () => {
  assert.equal(planCollection([], 1).totals.toCollect, 18);
  for (const target of [0, -1, 1.5, Number.NaN]) {
    assert.throws(() => planCollection([], target), RangeError);
  }
});

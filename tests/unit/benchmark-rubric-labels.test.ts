import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { benchmarkDimensionLabels, validateBenchmarkCorpus } from '../../src/benchmark/validate.ts';
import type { BenchmarkDimension } from '../../src/benchmark/types.ts';
import { fixtureCase, labelFor } from '../helpers/benchmark-fixtures.ts';

const RUBRIC = readFileSync(
  join(import.meta.dirname, '../../docs/evaluator/BENCHMARK_ANNOTATION_RUBRIC.md'),
  'utf8',
);

/** The labels one section of the rubric tells a reviewer to write: “… → `LABEL`”. */
function taught(section: string): string[] {
  const start = RUBRIC.indexOf(`### ${section} `);
  assert.notEqual(start, -1, `the rubric has no section ${section}`);
  const text = RUBRIC.slice(start, RUBRIC.indexOf('\n### ', start + 1));
  return [
    ...new Set([...text.matchAll(/→\s+`([A-Z_]+)`/g)].map((match) => String(match[1]))),
  ].sort();
}

test('a reviewer who follows the rubric writes labels that are accepted, and no accepted label is untaught', () => {
  const sections: [BenchmarkDimension, string][] = [
    ['EVIDENCE_SUPPORT', '4.1'],
    ['ANSWER_FIDELITY', '4.2'],
    ['CITATION_SUPPORT', '4.3'],
    ['ATTRIBUTION', '4.4'],
  ];
  for (const [dimension, section] of sections) {
    assert.deepEqual(taught(section), [...benchmarkDimensionLabels(dimension)].sort(), dimension);
  }
});

test('a case can record an invented source, conditional support and false sole credit', () => {
  const issuesWith = (dimension: BenchmarkDimension, label: string): string => {
    const value = fixtureCase({
      id: 'labels',
      reviewedBy: ['dana'],
      reviewerLabels: [labelFor('dana', dimension, 'st1', label)],
    });
    return JSON.stringify(validateBenchmarkCorpus([{ index: 0, value }]).issues);
  };
  assert.equal(issuesWith('CITATION_SUPPORT', 'SOURCE_NOT_FOUND'), '[]');
  assert.equal(issuesWith('CITATION_SUPPORT', 'SUPPORTS_WITH_CONDITIONS'), '[]');
  assert.equal(issuesWith('ATTRIBUTION', 'FALSE_SOLE_CREDIT'), '[]');
  assert.match(issuesWith('CITATION_SUPPORT', 'NOT_SUPPORTED'), /write DOES_NOT_SUPPORT/);
});

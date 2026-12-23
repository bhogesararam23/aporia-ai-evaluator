import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifyReportText,
  redactReport,
  REDACTION_CATEGORIES,
} from '../../src/reporting/redaction.ts';
import type { ReportSnapshot } from '../../src/reporting/types.ts';
import { fullSnapshot } from '../helpers/reporting-full.ts';

function texts(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((item) => texts(item, `${path}[]`));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, item]) =>
      texts(item, path === '' ? key : `${path}.${key}`),
    );
  }
  return [];
}

const ALL = { categories: REDACTION_CATEGORIES, terms: [] };

test('every text position in a complete report is classified', () => {
  const unknown = [...new Set(texts(fullSnapshot()).map(([path]) => path))].filter(
    (path) => classifyReportText(path) === null,
  );
  assert.deepEqual(unknown, []);
});

test('an unknown field is withheld and disclosed, even when nothing was chosen', () => {
  const snapshot = {
    ...fullSnapshot(),
    addedLater: [{ secret: 'private wording' }],
  } as unknown as ReportSnapshot;
  const shared = redactReport(snapshot, { categories: [], terms: [] });
  assert.doesNotMatch(JSON.stringify(shared), /private wording/);
  assert.deepEqual(
    shared.redaction?.withheld.map((entry) => [entry.category, entry.fields]),
    [['UNCLASSIFIED', 1]],
  );
});

test('withholding everything leaves no operator wording, name, quote or address behind', () => {
  const original = fullSnapshot();
  for (const [path, value] of texts(redactReport(original, ALL))) {
    if (Array.isArray(classifyReportText(path))) {
      assert.match(value, /^\[withheld: \w+\]$/, path);
    }
  }
  const text = JSON.stringify(redactReport(original, ALL));
  for (const wording of [
    'Page finding',
    'Finding owner',
    'Disputed statement',
    'policy.example',
    'cited.example',
    'created by Ram',
    'Excerpt for',
  ]) {
    assert.ok(!text.includes(wording), wording);
  }
});

test('a suggestion copied from a page finding is withheld with the page text', () => {
  const shared = redactReport(fullSnapshot(), { categories: ['WEBSITE'], terms: [] });
  const copied = shared.remediation.filter((item) => item.id.startsWith('audit.'));
  assert.ok(copied.length > 0);
  assert.ok(copied.every((item) => item.action === '[withheld: website]'));
  assert.ok(shared.remediation.some((item) => !item.action.startsWith('[withheld')));
});

test('figures, versions and coverage never change, and the original is untouched', () => {
  const original = fullSnapshot();
  const before = structuredClone(original);
  const shared = redactReport(original, { ...ALL, terms: ['e', 'rate', 'metrics', 'supported'] });
  assert.deepEqual(original, before);
  assert.deepEqual(shared.coverage, original.coverage);
  assert.deepEqual(
    shared.runs.map((run) => run.metrics),
    original.runs.map((run) => run.metrics),
  );
  assert.equal(shared.report.metricsVersion, original.report.metricsVersion);
  assert.equal(
    shared.claims[0]?.propositions[0]?.derivedStatus.status,
    original.claims[0]?.propositions[0]?.derivedStatus.status,
  );
});

test('words are removed from kept text whatever their case or spacing, and only counted', () => {
  const base = fullSnapshot();
  const snapshot = {
    ...base,
    report: { ...base.report, title: 'ANN  Example and Ann (a.b)' },
  };
  const shared = redactReport(snapshot, {
    categories: [],
    terms: ['ann', 'Ann Example', 'a.b', ' '],
  });
  assert.equal(shared.report.title, '[withheld] and [withheld] ([withheld])');
  assert.ok((shared.redaction?.termReplacements ?? 0) >= 3);
  assert.doesNotMatch(
    JSON.stringify(shared.redaction),
    /ann/i,
    'the disclosure does not repeat them',
  );
});

test('a chosen category with nothing in it is disclosed as zero', () => {
  const shared = redactReport(
    { ...fullSnapshot(), findings: [] },
    { categories: ['FINDINGS'], terms: [] },
  );
  assert.deepEqual(
    shared.redaction?.withheld.map((entry) => [entry.category, entry.fields]),
    [['FINDINGS', 0]],
  );
});

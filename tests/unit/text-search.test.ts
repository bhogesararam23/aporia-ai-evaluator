import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchRecord, searchWords } from '../../src/core/textSearch.ts';

const marked = (fields: readonly string[], query: string): string | null =>
  matchRecord(fields, searchWords(query))
    ?.parts.map((part) => (part.match ? `[${part.text}]` : part.text))
    .join('') ?? null;

test('every word must be found, in any order, without regard to case or accents', () => {
  assert.equal(marked(['The École report'], 'REPORT ecole'), 'The [École] [report]');
  assert.equal(marked(['José built it'], 'jose'), '[José] built it');
  assert.equal(marked(['Jose\u0301 built it'], 'josé'), '[Jose\u0301] built it');
  assert.equal(marked(['The report'], 'report missing'), null);
});

test('the words may be spread over the fields of one record', () => {
  assert.equal(marked(['Release notes', 'Dana Example'], 'dana release'), '[Release] notes');
});

test('an empty query finds nothing rather than everything', () => {
  assert.deepEqual(searchWords('  \n '), []);
  assert.equal(marked(['anything'], ' '), null);
});

test('long text is cut around the first hit, and overlapping hits are marked once', () => {
  const text = `${'a '.repeat(200)}needle${' b'.repeat(200)}`;
  const result = marked([text], 'needle') ?? '';
  assert.match(result, /^… ?.*\[needle\].*…$/);
  assert.ok(result.length < 300);
  assert.equal(marked(['banana'], 'ana nan'), 'b[ana][n]a');
});

test('characters that change length when folded keep the excerpt aligned', () => {
  assert.equal(marked(['ﬁnal İstanbul result'], 'result'), 'ﬁnal İstanbul [result]');
  assert.equal(marked(['ﬁnal'], 'fi'), '[ﬁ]nal');
  assert.equal(marked(['👩‍🔬 lab notes'], 'lab'), '👩‍🔬 [lab] notes');
});

test('special characters are searched as themselves', () => {
  assert.equal(marked(['100% (a_b)'], '%'), '100[%] (a_b)');
  assert.equal(marked(['100 (a_b)'], '(a_b)'), '100 [(a_b)]');
});

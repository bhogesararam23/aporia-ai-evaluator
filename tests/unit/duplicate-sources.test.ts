import assert from 'node:assert/strict';
import { test } from 'node:test';
import { possibleDuplicates } from '../../src/core/duplicateSources.ts';

const source = (id: string, canonicalUri: string | null = null) => ({ id, canonicalUri });
const SENTENCE = 'The project released version 1.0 on 4 May 2026 after two years.';

test('two records of one address point at each other', () => {
  const found = possibleDuplicates(
    [
      source('a', 'https://Example.com/post#top'),
      source('b', 'https://example.com/post'),
      source('c', 'https://example.com/other'),
      source('d'),
      source('e'),
    ],
    [],
  );
  assert.deepEqual([...found.keys()].sort(), ['a', 'b']);
  assert.deepEqual(found.get('a'), [{ sourceId: 'b', signs: ['SAME_ADDRESS'] }]);
});

test('an identical excerpt is found whatever its spacing or case, and signs add up', () => {
  const found = possibleDuplicates(
    [source('a', 'https://one.example/'), source('b', 'https://one.example/'), source('c')],
    [
      { sourceId: 'a', excerpt: SENTENCE },
      { sourceId: 'b', excerpt: SENTENCE.toUpperCase().replaceAll(' ', '\n ') },
      { sourceId: 'c', excerpt: SENTENCE },
    ],
  );
  assert.deepEqual(found.get('a'), [
    { sourceId: 'b', signs: ['SAME_ADDRESS', 'SAME_EXCERPT'] },
    { sourceId: 'c', signs: ['SAME_EXCERPT'] },
  ]);
});

test('short excerpts and repeats within one source say nothing', () => {
  const found = possibleDuplicates(
    [source('a'), source('b')],
    [
      { sourceId: 'a', excerpt: '4 May 2026' },
      { sourceId: 'b', excerpt: '4 May 2026' },
      { sourceId: 'a', excerpt: SENTENCE },
      { sourceId: 'a', excerpt: SENTENCE },
    ],
  );
  assert.equal(found.size, 0);
});

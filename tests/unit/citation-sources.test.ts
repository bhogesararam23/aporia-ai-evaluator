import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CITATION_LINK_BASES,
  CITATION_LINK_BASIS_LABELS,
  citationHost,
  citationIdentity,
  groupCitations,
  suggestSources,
} from '../../src/core/citationSources.ts';

const source = (id: string, canonicalUri: string | null) => ({ id, title: id, canonicalUri });

test('tracking parameters, www, fragments and scheme do not hide a match', () => {
  const found = suggestSources('https://www.example.com/work/?utm_source=x&id=2#top', [
    source('s1', 'http://example.com/work?id=2'),
  ]);
  assert.deepEqual(
    found.map((entry) => [entry.source.id, entry.strength]),
    [['s1', 'SAME_DOCUMENT']],
  );
});

test('a different page on the same site is offered as weaker, after an exact match', () => {
  const found = suggestSources('https://example.com/a', [
    source('s1', 'https://example.com/b'),
    source('s2', 'https://example.com/a'),
    source('s3', 'https://other.example/a'),
    source('s4', null),
    source('s5', 'not a url'),
  ]);
  assert.deepEqual(
    found.map((entry) => [entry.source.id, entry.strength]),
    [
      ['s2', 'SAME_DOCUMENT'],
      ['s1', 'SAME_SITE'],
    ],
  );
});

test('a meaningful query string keeps two documents apart', () => {
  const found = suggestSources('https://example.com/view?id=1', [
    source('s1', 'https://example.com/view?id=2'),
  ]);
  assert.equal(found[0]?.strength, 'SAME_SITE');
});

test('an unusable address suggests nothing and never throws', () => {
  for (const url of ['', 'nonsense', 'javascript:alert(1)', 'mailto:a@example.com']) {
    assert.equal(citationIdentity(url), null, url);
    assert.equal(citationHost(url), null);
    assert.deepEqual(suggestSources(url, [source('s1', 'https://example.com/')]), []);
  }
});

test('citations of one page are grouped, most cited first, in a stable order', () => {
  const groups = groupCitations([
    { url: 'https://b.example/x' },
    { url: 'https://a.example/x' },
    { url: 'https://www.b.example/x#1' },
    { url: 'broken' },
  ]);
  assert.deepEqual(
    groups.map((group) => [group.identity, group.host, group.citations.length]),
    [
      ['https://b.example/x', 'b.example', 2],
      ['broken', null, 1],
      ['https://a.example/x', 'a.example', 1],
    ],
  );
});

test('every link basis is labelled', () => {
  for (const basis of CITATION_LINK_BASES) assert.ok(CITATION_LINK_BASIS_LABELS[basis].length > 0);
});

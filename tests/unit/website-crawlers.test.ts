import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CRAWLERS,
  CRAWLER_CATALOGUE_CHECKED_ON,
  CRAWLER_CATALOGUE_NOTE,
  CRAWLER_CATALOGUE_VERSION,
  CRAWLER_PURPOSE_LABELS,
  CRAWLER_PURPOSES,
} from '../../src/website/crawlers.ts';
import { productToken } from '../../src/website/robots.ts';

test('every crawler record names its vendor page and a token robots.txt can carry', () => {
  for (const crawler of CRAWLERS) {
    assert.equal(new URL(crawler.sourceUrl).protocol, 'https:', crawler.token);
    // RFC 9309 limits a product token to letters, underscores and hyphens.
    assert.match(crawler.token, /^[A-Za-z_-]+$/);
    assert.equal(productToken(crawler.token), crawler.token.toLowerCase());
    assert.ok(crawler.statedPurpose.length > 0);
  }
});

test('tokens are unique ignoring case, because robots.txt matching ignores case', () => {
  assert.equal(new Set(CRAWLERS.map((entry) => entry.token.toLowerCase())).size, CRAWLERS.length);
});

test('every purpose is labelled and used', () => {
  for (const purpose of CRAWLER_PURPOSES) {
    assert.ok(CRAWLER_PURPOSE_LABELS[purpose].length > 0);
    assert.ok(
      CRAWLERS.some((entry) => entry.purpose === purpose),
      purpose,
    );
  }
});

test('a fetcher whose vendor says it can ignore robots.txt carries that caveat', () => {
  for (const token of ['ChatGPT-User', 'Perplexity-User', 'Meta-ExternalFetcher', 'Amzn-User']) {
    assert.ok(CRAWLERS.find((entry) => entry.token === token)?.robotsCaveat, token);
  }
});

test('the catalogue says when it was read and what it leaves out', () => {
  assert.ok(CRAWLER_CATALOGUE_VERSION.endsWith(CRAWLER_CATALOGUE_CHECKED_ON));
  assert.match(CRAWLER_CATALOGUE_NOTE, /not checked/);
  assert.match(CRAWLER_CATALOGUE_NOTE, /does not mean a page is crawled, indexed or cited/);
});

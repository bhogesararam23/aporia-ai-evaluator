import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  analyzeSitePolicy,
  policyPath,
  SITE_POLICY_AUDIT_VERSION,
  type SitePolicyInput,
} from '../../src/website/sitePolicy.ts';

const NOW = '2026-12-23T12:00:00.000Z';

function analyse(overrides: Partial<SitePolicyInput> = {}) {
  return analyzeSitePolicy({
    siteUrl: 'https://example.com/',
    robotsText: null,
    sitemapText: null,
    paths: [],
    now: NOW,
    ...overrides,
  });
}
function codes(result: ReturnType<typeof analyse>): string[] {
  return result.findings.map((finding) => finding.code);
}
function sitemapOf(...urls: string[]): string {
  return `<urlset>${urls.map((url) => `<url><loc>${url}</loc></url>`).join('')}</urlset>`;
}

test('blocking search crawlers is an issue; blocking training crawlers is only stated', () => {
  const search = analyse({ robotsText: 'User-agent: OAI-SearchBot\nDisallow: /' });
  const issue = search.findings.find((entry) => entry.code === 'ROBOTS_BLOCKS_SEARCH_CRAWLERS');
  assert.equal(issue?.severity, 'LIKELY_DISCOVERABILITY_ISSUE');
  assert.match(issue?.observation ?? '', /^Disallowed for: OAI-SearchBot\.$/);
  assert.equal(issue?.locator, 'robots.txt line 2');

  const training = analyse({ robotsText: 'User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /' });
  assert.deepEqual(codes(training), ['ROBOTS_BLOCKS_TRAINING_CRAWLERS']);
  assert.equal(training.findings[0]?.severity, 'INFORMATIONAL');
});

test('the matrix records the deciding rule for every crawler and path', () => {
  const result = analyse({
    robotsText: 'User-agent: *\nDisallow: /drafts/\nUser-agent: GPTBot\nDisallow: /',
    paths: ['/drafts/a', 'https://example.com/work?x=1#top'],
  });
  assert.deepEqual(result.paths, ['/', '/drafts/a', '/work?x=1']);
  const gpt = result.crawlers.find((row) => row.token === 'GPTBot');
  assert.deepEqual(gpt?.decisions[2], {
    path: '/work?x=1',
    allowed: false,
    groupMatch: 'NAMED',
    rule: 'Disallow: /',
    line: 4,
  });
  const google = result.crawlers.find((row) => row.token === 'Googlebot');
  assert.deepEqual(
    google?.decisions.map((decision) => decision.allowed),
    [true, false, true],
  );
});

test('missing text is reported as not checked, never as allowed', () => {
  const result = analyse({ sitemapText: sitemapOf('https://example.com/') });
  assert.equal(result.robots, null);
  assert.deepEqual(result.crawlers, []);
  assert.ok(result.unavailableChecks.some((check) => check.code === 'ROBOTS_NOT_SUPPLIED'));
  assert.equal(result.version, SITE_POLICY_AUDIT_VERSION);
});

test('a sitemap that contradicts robots.txt is reported once with the pages', () => {
  const result = analyse({
    robotsText: 'User-agent: *\nDisallow: /old/',
    sitemapText: sitemapOf('https://example.com/', 'https://example.com/old/a'),
  });
  const finding = result.findings.find((entry) => entry.code === 'SITEMAP_LISTS_DISALLOWED_PAGES');
  assert.match(finding?.observation ?? '', /^1 listed URL.*https:\/\/example\.com\/old\/a/);
});

test('a page missing from the sitemap is housekeeping, and an index is not searched for pages', () => {
  const urls = analyse({ sitemapText: sitemapOf('https://example.com/'), paths: ['/about'] });
  assert.deepEqual(codes(urls), ['SITEMAP_PAGE_NOT_LISTED']);
  assert.equal(urls.findings[0]?.observation, '/about');
  const index = analyse({
    sitemapText:
      '<sitemapindex><sitemap><loc>https://example.com/a.xml</loc></sitemap></sitemapindex>',
    paths: ['/about'],
  });
  assert.deepEqual(codes(index), []);
});

test('an error page served as robots.txt, dead lines and odd directives are each named', () => {
  assert.ok(
    codes(analyse({ robotsText: '<!DOCTYPE html><html></html>' })).includes(
      'ROBOTS_LOOKS_LIKE_HTML',
    ),
  );
  assert.deepEqual(
    codes(
      analyse({
        robotsText: 'User-agent: *\nDisalow: /x\nCrawl-delay: 9\nSitemap: /sitemap.xml',
      }),
    ),
    ['ROBOTS_INEFFECTIVE_LINES', 'ROBOTS_NON_STANDARD_DIRECTIVES', 'ROBOTS_SITEMAP_NOT_ABSOLUTE'],
  );
  assert.deepEqual(codes(analyse({ robotsText: '# nothing here' })), ['ROBOTS_NO_GROUPS']);
});

test('many sitemap problems of one kind become one finding with a count', () => {
  const result = analyse({ sitemapText: sitemapOf('/a', '/b', '/c', 'https://example.com/') });
  assert.deepEqual(codes(result), ['SITEMAP_INVALID_LOC']);
  assert.match(result.findings[0]?.observation ?? '', /^3 entries\./);
  assert.deepEqual(result.sitemap?.problemCounts, { INVALID_LOC: 3 });
});

test('no finding promises crawling, indexing or citation', () => {
  const result = analyse({
    robotsText: 'User-agent: *\nDisallow: /',
    sitemapText: sitemapOf('https://example.com/'),
  });
  const text = JSON.stringify(result.findings);
  assert.doesNotMatch(text, /guarantee|will be (?:cited|indexed|crawled)/i);
});

test('only paths on the declared site can be checked', () => {
  assert.equal(policyPath('https://other.example/a', 'https://example.com/'), null);
  assert.equal(policyPath('http://example.com/a', 'https://example.com/'), null);
  assert.equal(policyPath('/a b', 'https://example.com/'), '/a%20b');
  assert.throws(() => analyse({ paths: ['https://other.example/'] }), /not a path on/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSitemap, sitemapLists, SITEMAP_MAX_URLS } from '../../src/website/sitemap.ts';
import { parseXml, XmlError } from '../../src/website/xml.ts';

const NOW = '2026-12-23T12:00:00.000Z';
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';

function urlset(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${NS}>\n${body}\n</urlset>`;
}
function codes(source: string, site: string | null = 'https://example.com/'): string[] {
  return parseSitemap(source, site, NOW).problems.map((problem) => problem.code);
}

test('a valid sitemap has entries and no problems', () => {
  const file = parseSitemap(
    urlset(
      '<url><loc>https://example.com/a?x=1&amp;y=2</loc><lastmod>2026-12-01</lastmod></url>\n<url><loc><![CDATA[https://example.com/b]]></loc><lastmod>2026-12-01T10:00:00+01:00</lastmod></url>',
    ),
    'https://example.com/',
    NOW,
  );
  assert.equal(file.kind, 'URLSET');
  assert.deepEqual(file.problems, []);
  assert.deepEqual(
    file.entries.map((entry) => [entry.url, entry.line]),
    [
      ['https://example.com/a?x=1&y=2', 3],
      ['https://example.com/b', 4],
    ],
  );
  assert.equal(sitemapLists(file, 'https://example.com/b#part'), true);
  assert.equal(sitemapLists(file, 'https://example.com/c'), false);
  assert.equal(sitemapLists(file, 'not a url'), false);
});

test('a sitemap index is recognised as one', () => {
  const file = parseSitemap(
    `<sitemapindex ${NS}><sitemap><loc>https://example.com/one.xml</loc></sitemap></sitemapindex>`,
    null,
    NOW,
  );
  assert.equal(file.kind, 'SITEMAP_INDEX');
  assert.equal(file.entries.length, 1);
});

test('each entry-level mistake is named', () => {
  assert.deepEqual(codes(urlset('<url><lastmod>2026-01-01</lastmod></url>')), ['MISSING_LOC']);
  assert.deepEqual(codes(urlset('<url><loc>/relative</loc></url>')), ['INVALID_LOC']);
  assert.deepEqual(codes(urlset('<url><loc>javascript:alert(1)</loc></url>')), ['INVALID_LOC']);
  assert.deepEqual(codes(urlset('<url><loc>https://other.example/a</loc></url>')), ['OTHER_HOST']);
  assert.deepEqual(codes(urlset(`<url><loc>https://example.com/${'a'.repeat(2048)}</loc></url>`)), [
    'LOC_TOO_LONG',
  ]);
  const twice = '<url><loc>https://example.com/a</loc></url>';
  assert.deepEqual(codes(urlset(twice + twice)), ['DUPLICATE_LOC']);
  assert.deepEqual(codes(urlset('')), ['NO_ENTRIES']);
});

test('dates are checked for format, for existing, and for being in the past', () => {
  const dated = (value: string): string[] =>
    codes(urlset(`<url><loc>https://example.com/a</loc><lastmod>${value}</lastmod></url>`));
  assert.deepEqual(dated('2026'), []);
  assert.deepEqual(dated('23/12/2026'), ['INVALID_LASTMOD']);
  assert.deepEqual(dated('2026-02-30'), ['INVALID_LASTMOD']);
  assert.deepEqual(dated('2026-12-01T10:00'), ['INVALID_LASTMOD'], 'a time needs a zone');
  assert.deepEqual(dated('2027-01-01'), ['FUTURE_LASTMOD']);
});

test('a mixed-host file is caught even when no site was declared', () => {
  assert.deepEqual(
    codes(
      urlset('<url><loc>https://a.example/</loc></url><url><loc>https://b.example/</loc></url>'),
      null,
    ),
    ['OTHER_HOST'],
  );
});

test('an extension element is not read as the page location', () => {
  assert.deepEqual(
    codes(
      urlset(
        '<url><image:image><image:loc>https://cdn.example/x.png</image:loc></image:image></url>',
      ),
    ),
    ['MISSING_LOC'],
  );
});

test('the URL limit is enforced', () => {
  const many = Array.from(
    { length: SITEMAP_MAX_URLS + 1 },
    (_unused, index) => `<url><loc>https://example.com/${String(index)}</loc></url>`,
  ).join('');
  assert.deepEqual(codes(urlset(many)), ['TOO_MANY_URLS']);
});

test('a broken file reports the line rather than guessing at a repair', () => {
  const broken = parseSitemap(urlset('<url>\n<loc>https://example.com/a</url>'), null, NOW);
  assert.equal(broken.kind, 'UNRECOGNISED');
  assert.deepEqual(
    broken.problems.map((problem) => [problem.code, problem.line]),
    [['NOT_WELL_FORMED', 4]],
  );
  assert.deepEqual(codes('<html><body>404</body></html>'), ['WRONG_ROOT']);
  assert.deepEqual(codes(urlset('<url><loc>https://example.com/?a=1&b=2</loc></url>')), [
    'NOT_WELL_FORMED',
  ]);
});

test('the reader refuses declarations, so there is no entity to fetch or expand', () => {
  const bomb = '<!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><urlset>&b;</urlset>';
  assert.throws(() => parseXml(bomb), /DOCTYPE/);
  assert.throws(() => parseXml('<a>&undefined;</a>'), XmlError);
});

test('structural mistakes are refused with a reason', () => {
  for (const [source, reason] of [
    ['', /no root/],
    ['text', /outside the root/],
    ['<a></a><b></b>', /more than one root/],
    ['<a>', /never closed/],
    ['</a>', /never opened/],
    ['<a><!-- x', /comment is never closed/],
    ['<a b=c></a>', /not well formed/],
    ['<a>'.repeat(40), /nested/],
  ] as const) {
    assert.throws(() => parseXml(source), reason, source);
  }
});

test('a one-line file is read in time proportional to its size', () => {
  // Counted rather than timed, so the result does not depend on how busy the machine is.
  const original = Object.getOwnPropertyDescriptor(String.prototype, 'indexOf');
  assert.ok(original);
  const find = original.value as (search: string, from?: number) => number;
  const scanned = (urls: number): number => {
    const source = urlset('<url><loc>https://example.com/a</loc></url>'.repeat(urls));
    let total = 0;
    String.prototype.indexOf = function (this: string, search: string, from = 0): number {
      const found = find.call(this, search, from);
      total += (found === -1 ? this.length : found) - from;
      return found;
    };
    try {
      parseSitemap(source, null, NOW);
    } finally {
      Object.defineProperty(String.prototype, 'indexOf', original);
    }
    return total;
  };
  assert.ok(scanned(2000) < scanned(1000) * 3, 'doubling the file must not quadruple the work');
});

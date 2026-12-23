/**
 * Sitemap reading against the sitemaps.org protocol, over text the operator supplies.
 *
 * A sitemap advertises URLs. Nothing here fetches one, so a listed URL is not shown to exist, to respond, or to be
 * indexed anywhere.
 */
import { parseXml, XmlError, type XmlElement } from './xml.ts';

/** Protocol limits, read at https://www.sitemaps.org/protocol.html on 2026-12-23. */
export const SITEMAP_MAX_URLS = 50_000;
export const SITEMAP_MAX_BYTES = 52_428_800;
export const SITEMAP_MAX_LOC_LENGTH = 2048;

export type SitemapKind = 'URLSET' | 'SITEMAP_INDEX' | 'UNRECOGNISED';

export interface SitemapEntry {
  /** The location exactly as written, so a report can quote it. */
  readonly loc: string;
  /** The parsed absolute http(s) URL, or `null` when the location is not one. */
  readonly url: string | null;
  readonly lastmod: string | null;
  readonly line: number;
}

export type SitemapProblemCode =
  | 'NOT_WELL_FORMED'
  | 'WRONG_ROOT'
  | 'NO_ENTRIES'
  | 'TOO_MANY_URLS'
  | 'MISSING_LOC'
  | 'INVALID_LOC'
  | 'LOC_TOO_LONG'
  | 'OTHER_HOST'
  | 'DUPLICATE_LOC'
  | 'INVALID_LASTMOD'
  | 'FUTURE_LASTMOD';

export interface SitemapProblem {
  readonly code: SitemapProblemCode;
  readonly line: number;
  readonly detail: string;
}

export interface SitemapFile {
  readonly kind: SitemapKind;
  readonly entries: readonly SitemapEntry[];
  readonly problems: readonly SitemapProblem[];
  readonly byteLength: number;
}

// The W3C Datetime profile the protocol names: a date, optionally with a time that then needs a zone.
const W3C_DATETIME =
  /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01])(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?)?)?$/;

function httpUrlOrNull(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function childText(element: XmlElement, name: string): string | null {
  // Only the protocol's own elements: `image:loc` belongs to an extension and says nothing about this page.
  const child = element.children.find(
    (entry) => entry.name === name && entry.prefix === element.prefix,
  );
  return child === undefined || child.text === '' ? null : child.text;
}

function isRealDate(value: string): boolean {
  if (!W3C_DATETIME.test(value)) {
    return false;
  }
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    return true;
  }
  // `Date` rolls 30 February into March, so the parts are compared after the round trip.
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Read a sitemap and list what is wrong with it.
 *
 * `siteUrl` is the site the operator says this file belongs to; without it, the first valid location stands in,
 * which can still catch a mixed file. `now` decides whether a date is in the future and comes from the caller.
 */
export function parseSitemap(source: string, siteUrl: string | null, now: string): SitemapFile {
  const byteLength = Buffer.byteLength(source, 'utf8');
  let root: XmlElement;
  try {
    root = parseXml(source);
  } catch (error) {
    if (!(error instanceof XmlError)) {
      throw error;
    }
    return {
      kind: 'UNRECOGNISED',
      entries: [],
      problems: [{ code: 'NOT_WELL_FORMED', line: error.line, detail: error.message }],
      byteLength,
    };
  }
  const kind: SitemapKind =
    root.name === 'urlset'
      ? 'URLSET'
      : root.name === 'sitemapindex'
        ? 'SITEMAP_INDEX'
        : 'UNRECOGNISED';
  if (kind === 'UNRECOGNISED') {
    return {
      kind,
      entries: [],
      problems: [
        {
          code: 'WRONG_ROOT',
          line: root.line,
          detail: `The root element is <${root.name}>; a sitemap starts with <urlset> or <sitemapindex>.`,
        },
      ],
      byteLength,
    };
  }

  const itemName = kind === 'URLSET' ? 'url' : 'sitemap';
  const items = root.children.filter((child) => child.name === itemName);
  const problems: SitemapProblem[] = [];
  const entries: SitemapEntry[] = [];
  if (items.length === 0) {
    problems.push({
      code: 'NO_ENTRIES',
      line: root.line,
      detail: `No <${itemName}> element was found.`,
    });
  }
  if (items.length > SITEMAP_MAX_URLS) {
    problems.push({
      code: 'TOO_MANY_URLS',
      line: root.line,
      detail: `${String(items.length)} entries; the protocol allows ${String(SITEMAP_MAX_URLS)}. Split the file and list the parts in a sitemap index.`,
    });
  }

  let host = siteUrl === null ? null : (httpUrlOrNull(siteUrl)?.host ?? null);
  const firstLine = new Map<string, number>();
  for (const item of items) {
    const loc = childText(item, 'loc');
    const lastmod = childText(item, 'lastmod');
    if (loc === null) {
      problems.push({
        code: 'MISSING_LOC',
        line: item.line,
        detail: `<${itemName}> has no <loc>.`,
      });
      continue;
    }
    const url = httpUrlOrNull(loc);
    entries.push({ loc, url: url?.toString() ?? null, lastmod, line: item.line });
    const shown = loc.slice(0, 200);
    if (url === null) {
      problems.push({
        code: 'INVALID_LOC',
        line: item.line,
        detail: `"${shown}" is not an absolute http or https URL.`,
      });
    } else {
      if (loc.length >= SITEMAP_MAX_LOC_LENGTH) {
        problems.push({
          code: 'LOC_TOO_LONG',
          line: item.line,
          detail: `The URL is ${String(loc.length)} characters; the protocol requires fewer than ${String(SITEMAP_MAX_LOC_LENGTH)}.`,
        });
      }
      host ??= url.host;
      if (url.host !== host) {
        problems.push({
          code: 'OTHER_HOST',
          line: item.line,
          detail: `"${shown}" is on ${url.host}, not ${host}.`,
        });
      }
      const seen = firstLine.get(url.toString());
      if (seen === undefined) {
        firstLine.set(url.toString(), item.line);
      } else {
        problems.push({
          code: 'DUPLICATE_LOC',
          line: item.line,
          detail: `"${shown}" was already listed on line ${String(seen)}.`,
        });
      }
    }
    if (lastmod !== null) {
      if (!isRealDate(lastmod)) {
        problems.push({
          code: 'INVALID_LASTMOD',
          line: item.line,
          detail: `"${lastmod.slice(0, 60)}" is not a W3C date such as 2026-12-23 or 2026-12-23T09:00:00Z.`,
        });
      } else if (Date.parse(lastmod) > Date.parse(now)) {
        problems.push({
          code: 'FUTURE_LASTMOD',
          line: item.line,
          detail: `${lastmod} is later than the time of this check.`,
        });
      }
    }
  }
  return { kind, entries, problems, byteLength };
}

/** Whether a sitemap lists a page, compared as parsed URLs without a fragment. */
export function sitemapLists(file: SitemapFile, pageUrl: string): boolean {
  const target = httpUrlOrNull(pageUrl);
  if (target === null) {
    return false;
  }
  target.hash = '';
  return file.entries.some((entry) => entry.url === target.toString());
}

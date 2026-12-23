/**
 * Site policy analysis: what supplied robots.txt and sitemap text asks of crawlers.
 *
 * Search crawlers and training crawlers are reported separately and judged differently. Asking a search crawler to
 * stay away from a page the operator wants found is a likely discoverability problem. Asking a training crawler to
 * stay away is a publisher's choice, so it is stated and never scored as a defect.
 */
import { createHash } from 'node:crypto';
import {
  CRAWLERS,
  CRAWLER_CATALOGUE_VERSION,
  type CrawlerPurpose,
  type CrawlerRecord,
} from './crawlers.ts';
import { evaluateRobots, parseRobots, type RobotsFile, type RobotsGroupMatch } from './robots.ts';
import {
  parseSitemap,
  sitemapLists,
  SITEMAP_MAX_BYTES,
  type SitemapFile,
  type SitemapKind,
  type SitemapProblemCode,
} from './sitemap.ts';
import type { FindingSeverity, UnavailableCheck, WebsiteFinding } from './types.ts';

export const SITE_POLICY_AUDIT_VERSION = 'site-policy-audit-v1';
export const MAX_POLICY_PATHS = 20;

export interface SitePolicyInput {
  /** The site the operator says the text came from. Never contacted. */
  readonly siteUrl: string;
  readonly robotsText: string | null;
  readonly sitemapText: string | null;
  /** Paths or same-host URLs the operator wants checked. The site root is always checked. */
  readonly paths: readonly string[];
  readonly now: string;
}

export interface CrawlerDecision {
  readonly path: string;
  readonly allowed: boolean;
  readonly groupMatch: RobotsGroupMatch;
  readonly rule: string | null;
  readonly line: number | null;
}

export interface CrawlerPolicyRow {
  readonly token: string;
  readonly vendor: string;
  readonly purpose: CrawlerPurpose;
  readonly statedPurpose: string;
  readonly robotsCaveat: string | null;
  readonly sourceUrl: string;
  readonly decisions: readonly CrawlerDecision[];
}

export interface SitePolicyAnalysis {
  readonly version: string;
  readonly crawlerCatalogueVersion: string;
  readonly siteUrl: string;
  readonly paths: readonly string[];
  readonly robots: {
    readonly contentHash: string;
    readonly byteLength: number;
    readonly groupCount: number;
    readonly ruleCount: number;
    readonly sitemaps: readonly string[];
  } | null;
  readonly sitemap: {
    readonly contentHash: string;
    readonly byteLength: number;
    readonly kind: SitemapKind;
    readonly entryCount: number;
    readonly problemCounts: Readonly<Record<string, number>>;
  } | null;
  /** Empty when no robots.txt text was supplied: "not checked", not "everything allowed". */
  readonly crawlers: readonly CrawlerPolicyRow[];
  readonly findings: readonly WebsiteFinding[];
  readonly unavailableChecks: readonly UnavailableCheck[];
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** The path a robots rule is matched against: path plus query, never the fragment. */
export function policyPath(value: string, siteUrl: string): string | null {
  const site = new URL(siteUrl);
  let url: URL;
  try {
    url = new URL(value, site);
  } catch {
    return null;
  }
  return url.host === site.host && url.protocol === site.protocol
    ? `${url.pathname}${url.search}`
    : null;
}

const LISTED_LIMIT = 8;

function listed(values: readonly string[]): string {
  const shown = values.slice(0, LISTED_LIMIT).join(', ');
  return values.length > LISTED_LIMIT
    ? `${shown} and ${String(values.length - LISTED_LIMIT)} more`
    : shown;
}

function robotsFindings(
  file: RobotsFile,
  text: string,
  rows: readonly CrawlerPolicyRow[],
): WebsiteFinding[] {
  const findings: WebsiteFinding[] = [];
  const add = (
    code: string,
    severity: FindingSeverity,
    title: string,
    observation: string,
    rationale: string,
    recommendation: string,
    locator: string,
  ): void => {
    findings.push({
      code,
      severity,
      category: 'INDEXABILITY',
      title,
      observation,
      rationale,
      recommendation,
      locator,
    });
  };

  if (/^\s*(?:<!doctype html|<html[\s>])/i.test(text)) {
    add(
      'ROBOTS_LOOKS_LIKE_HTML',
      'LIKELY_DISCOVERABILITY_ISSUE',
      'The robots.txt text looks like an HTML page',
      'The supplied text begins with HTML markup.',
      'A server that answers /robots.txt with a web page gives crawlers no usable rules. Often it is an error page.',
      'Open /robots.txt directly and confirm it returns plain text.',
      'robots.txt line 1',
    );
  }
  if (file.groups.length === 0) {
    add(
      'ROBOTS_NO_GROUPS',
      'INFORMATIONAL',
      'The robots.txt text restricts no crawler',
      'No User-agent group was found.',
      'With no matching group, RFC 9309 applies no rules, so every path is allowed.',
      'No action is needed if this is intended.',
      'robots.txt',
    );
  }

  const blockedBy = (purpose: CrawlerPurpose, path: string): CrawlerPolicyRow[] =>
    rows.filter(
      (row) =>
        row.purpose === purpose &&
        row.decisions.some((decision) => decision.path === path && !decision.allowed),
    );
  for (const { path } of rows[0]?.decisions ?? []) {
    const search = blockedBy('SEARCH', path);
    if (search.length > 0) {
      const lines = [
        ...new Set(
          search.flatMap((row) =>
            row.decisions.filter((entry) => entry.path === path).map((entry) => entry.line),
          ),
        ),
      ];
      add(
        'ROBOTS_BLOCKS_SEARCH_CRAWLERS',
        'LIKELY_DISCOVERABILITY_ISSUE',
        `Search crawlers are asked not to fetch ${path}`,
        `Disallowed for: ${listed(search.map((row) => row.token))}.`,
        'These vendors say they use these crawlers for search results. A page they are asked not to fetch is less likely to be read or cited there.',
        'If this page should be found, allow it for the crawlers you want. If the block is deliberate, keep it.',
        `robots.txt ${lines.map((line) => `line ${String(line)}`).join(', ')}`,
      );
    }
    const training = [...blockedBy('MODEL_TRAINING', path), ...blockedBy('OPEN_DATASET', path)];
    if (training.length > 0) {
      add(
        'ROBOTS_BLOCKS_TRAINING_CRAWLERS',
        'INFORMATIONAL',
        `Training or dataset crawlers are asked not to fetch ${path}`,
        `Disallowed for: ${listed(training.map((row) => row.token))}.`,
        'This is a publisher preference, not a defect. Allowing a search crawler and refusing a training crawler are separate choices.',
        'Confirm this matches what the site owner wants.',
        'robots.txt',
      );
    }
  }

  const ineffective = file.notes.filter((note) => note.code !== 'NON_STANDARD_DIRECTIVE');
  if (ineffective.length > 0) {
    add(
      'ROBOTS_INEFFECTIVE_LINES',
      'HOUSEKEEPING',
      'Some robots.txt lines may not do what they appear to',
      listed(ineffective.map((note) => `line ${String(note.line)} “${note.text}”`)),
      'These lines are misspelled, sit outside a group, name no crawler, or use a pattern that does not start with "/".',
      'Correct or remove each line, then check again.',
      `robots.txt line ${String(ineffective[0]?.line ?? 1)}`,
    );
  }
  const nonStandard = file.notes.filter((note) => note.code === 'NON_STANDARD_DIRECTIVE');
  if (nonStandard.length > 0) {
    add(
      'ROBOTS_NON_STANDARD_DIRECTIVES',
      'INFORMATIONAL',
      'Some directives are outside the robots.txt standard',
      listed(nonStandard.map((note) => `line ${String(note.line)} “${note.text}”`)),
      'RFC 9309 does not define these. Some crawlers read them and others say they do not.',
      'Do not rely on them alone for an important restriction.',
      `robots.txt line ${String(nonStandard[0]?.line ?? 1)}`,
    );
  }
  if (file.exceedsParseLimit) {
    add(
      'ROBOTS_OVER_PARSE_LIMIT',
      'LIKELY_DISCOVERABILITY_ISSUE',
      'The robots.txt text is longer than a crawler must read',
      `The text is ${String(file.byteLength)} bytes. Rules past 500 KiB were not evaluated here.`,
      'RFC 9309 requires crawlers to read only the first 500 KiB, so later rules may be ignored.',
      'Shorten the file, or move the important rules to the top.',
      'robots.txt',
    );
  }
  const badSitemaps = file.sitemaps.filter((entry) => !/^https?:\/\//i.test(entry.url));
  if (badSitemaps.length > 0) {
    add(
      'ROBOTS_SITEMAP_NOT_ABSOLUTE',
      'HOUSEKEEPING',
      'A Sitemap line is not an absolute URL',
      listed(badSitemaps.map((entry) => `line ${String(entry.line)} “${entry.url.slice(0, 120)}”`)),
      'A crawler needs the full address to find the sitemap.',
      'Write the complete URL, including https://.',
      `robots.txt line ${String(badSitemaps[0]?.line ?? 1)}`,
    );
  }
  return findings;
}

const SITEMAP_FINDINGS: Record<
  SitemapProblemCode,
  { severity: FindingSeverity; title: string; recommendation: string }
> = {
  NOT_WELL_FORMED: {
    severity: 'LIKELY_DISCOVERABILITY_ISSUE',
    title: 'The sitemap is not well-formed XML',
    recommendation: 'Fix the XML at the named line. A crawler may reject the whole file.',
  },
  WRONG_ROOT: {
    severity: 'LIKELY_DISCOVERABILITY_ISSUE',
    title: 'The supplied text is not a sitemap',
    recommendation: 'Confirm the sitemap address returns the sitemap and not another page.',
  },
  NO_ENTRIES: {
    severity: 'LIKELY_DISCOVERABILITY_ISSUE',
    title: 'The sitemap lists nothing',
    recommendation: 'Add the pages that should be found, or remove the empty sitemap.',
  },
  TOO_MANY_URLS: {
    severity: 'LIKELY_DISCOVERABILITY_ISSUE',
    title: 'The sitemap has more entries than the protocol allows',
    recommendation: 'Split it and list the parts in a sitemap index.',
  },
  MISSING_LOC: {
    severity: 'LIKELY_DISCOVERABILITY_ISSUE',
    title: 'Some sitemap entries name no page',
    recommendation: 'Give every entry a <loc>.',
  },
  INVALID_LOC: {
    severity: 'LIKELY_DISCOVERABILITY_ISSUE',
    title: 'Some sitemap locations are not absolute web addresses',
    recommendation: 'Write each <loc> as a complete http or https URL.',
  },
  LOC_TOO_LONG: {
    severity: 'HOUSEKEEPING',
    title: 'Some sitemap locations are too long',
    recommendation: 'Use a shorter URL.',
  },
  OTHER_HOST: {
    severity: 'LIKELY_DISCOVERABILITY_ISSUE',
    title: 'The sitemap lists pages on another host',
    recommendation: 'Keep one host per sitemap, matching the site it is served from.',
  },
  DUPLICATE_LOC: {
    severity: 'HOUSEKEEPING',
    title: 'The sitemap lists some pages more than once',
    recommendation: 'List each page once.',
  },
  INVALID_LASTMOD: {
    severity: 'HOUSEKEEPING',
    title: 'Some last-modified dates are not valid',
    recommendation: 'Use a W3C date such as 2026-12-23.',
  },
  FUTURE_LASTMOD: {
    severity: 'HOUSEKEEPING',
    title: 'Some last-modified dates are in the future',
    recommendation: 'Record when the page was last modified, not when the sitemap was generated.',
  },
};

function sitemapFindings(
  file: SitemapFile,
  input: SitePolicyInput,
  robots: RobotsFile | null,
  crawlers: readonly CrawlerRecord[],
): WebsiteFinding[] {
  const findings: WebsiteFinding[] = [];
  for (const code of Object.keys(SITEMAP_FINDINGS) as SitemapProblemCode[]) {
    const problems = file.problems.filter((problem) => problem.code === code);
    const first = problems[0];
    if (first === undefined) {
      continue;
    }
    const copy = SITEMAP_FINDINGS[code];
    findings.push({
      code: `SITEMAP_${code}`,
      severity: copy.severity,
      category: 'INDEXABILITY',
      title: copy.title,
      observation:
        problems.length === 1
          ? first.detail
          : `${String(problems.length)} entries. The first: ${first.detail}`,
      rationale: 'Checked against the sitemaps.org protocol, using only the supplied text.',
      recommendation: copy.recommendation,
      locator: `sitemap line ${String(first.line)}`,
    });
  }
  if (file.byteLength > SITEMAP_MAX_BYTES) {
    findings.push({
      code: 'SITEMAP_TOO_LARGE',
      severity: 'LIKELY_DISCOVERABILITY_ISSUE',
      category: 'INDEXABILITY',
      title: 'The sitemap is larger than the protocol allows',
      observation: `${String(file.byteLength)} bytes.`,
      rationale: 'The protocol limit is 50 MB uncompressed.',
      recommendation: 'Split it and list the parts in a sitemap index.',
      locator: 'sitemap',
    });
  }
  if (file.kind !== 'URLSET') {
    return findings;
  }

  const site = new URL(input.siteUrl);
  const missing = input.paths.filter((path) => !sitemapLists(file, new URL(path, site).toString()));
  if (missing.length > 0) {
    findings.push({
      code: 'SITEMAP_PAGE_NOT_LISTED',
      severity: 'HOUSEKEEPING',
      category: 'INDEXABILITY',
      title: 'Some checked pages are not in the sitemap',
      observation: listed(missing),
      rationale:
        'A sitemap helps crawlers discover pages, but a page can also be found through links. Another sitemap may list these pages.',
      recommendation: 'Add the pages that should be found.',
      locator: 'sitemap',
    });
  }
  if (robots !== null) {
    const search = crawlers.filter((crawler) => crawler.purpose === 'SEARCH');
    const contradicted = file.entries.filter((entry) => {
      const path = entry.url === null ? null : policyPath(entry.url, input.siteUrl);
      return (
        path !== null &&
        search.length > 0 &&
        search.every((crawler) => !evaluateRobots(robots, crawler.token, path).allowed)
      );
    });
    const first = contradicted[0];
    if (first !== undefined) {
      findings.push({
        code: 'SITEMAP_LISTS_DISALLOWED_PAGES',
        severity: 'LIKELY_DISCOVERABILITY_ISSUE',
        category: 'INDEXABILITY',
        title: 'The sitemap advertises pages robots.txt disallows',
        observation: `${String(contradicted.length)} listed URL(s) are disallowed for every search crawler checked: ${listed(contradicted.map((entry) => entry.loc))}.`,
        rationale: 'The two files disagree about whether these pages should be fetched.',
        recommendation: 'Allow the pages in robots.txt, or remove them from the sitemap.',
        locator: `sitemap line ${String(first.line)}`,
      });
    }
  }
  return findings;
}

/** Analyse the supplied text. Throws only on a site URL or path the caller should have validated. */
export function analyzeSitePolicy(
  input: SitePolicyInput,
  crawlers: readonly CrawlerRecord[] = CRAWLERS,
): SitePolicyAnalysis {
  const paths = [
    ...new Set(
      ['/', ...input.paths].map((value) => {
        const path = policyPath(value, input.siteUrl);
        if (path === null) {
          throw new Error(`"${value}" is not a path on ${input.siteUrl}.`);
        }
        return path;
      }),
    ),
  ];
  const robots = input.robotsText === null ? null : parseRobots(input.robotsText);
  const sitemap =
    input.sitemapText === null ? null : parseSitemap(input.sitemapText, input.siteUrl, input.now);
  const rows: CrawlerPolicyRow[] =
    robots === null
      ? []
      : crawlers.map((crawler) => ({
          ...crawler,
          decisions: paths.map((path) => {
            const decision = evaluateRobots(robots, crawler.token, path);
            return {
              path,
              allowed: decision.allowed,
              groupMatch: decision.groupMatch,
              rule:
                decision.rule === null
                  ? null
                  : `${decision.rule.type === 'ALLOW' ? 'Allow' : 'Disallow'}: ${decision.rule.pattern}`,
              line: decision.rule?.line ?? null,
            };
          }),
        }));

  const problemCounts: Record<string, number> = {};
  for (const problem of sitemap?.problems ?? []) {
    problemCounts[problem.code] = (problemCounts[problem.code] ?? 0) + 1;
  }
  const unavailable = (code: string, label: string, reason: string): UnavailableCheck => ({
    code,
    label,
    reason,
  });
  return {
    version: SITE_POLICY_AUDIT_VERSION,
    crawlerCatalogueVersion: CRAWLER_CATALOGUE_VERSION,
    siteUrl: input.siteUrl,
    paths,
    robots:
      robots === null || input.robotsText === null
        ? null
        : {
            contentHash: sha256(input.robotsText),
            byteLength: robots.byteLength,
            groupCount: robots.groups.length,
            ruleCount: robots.groups.reduce((total, group) => total + group.rules.length, 0),
            sitemaps: robots.sitemaps.map((entry) => entry.url),
          },
    sitemap:
      sitemap === null || input.sitemapText === null
        ? null
        : {
            contentHash: sha256(input.sitemapText),
            byteLength: sitemap.byteLength,
            kind: sitemap.kind,
            entryCount: sitemap.entries.length,
            problemCounts,
          },
    crawlers: rows,
    findings: [
      ...(robots === null || input.robotsText === null
        ? []
        : robotsFindings(robots, input.robotsText, rows)),
      ...(sitemap === null ? [] : sitemapFindings(sitemap, { ...input, paths }, robots, crawlers)),
    ],
    unavailableChecks: [
      ...(robots === null
        ? [unavailable('ROBOTS_NOT_SUPPLIED', 'Crawler rules', 'No robots.txt text was supplied.')]
        : []),
      ...(sitemap === null
        ? [unavailable('SITEMAP_NOT_SUPPLIED', 'Sitemap', 'No sitemap text was supplied.')]
        : []),
      unavailable(
        'LIVE_FILES',
        'What the site serves now',
        'Nothing was fetched. The text may differ from what the site serves, or serves to a particular crawler.',
      ),
      unavailable(
        'PAGE_LEVEL_DIRECTIVES',
        'Page and header directives',
        'Robots meta tags and X-Robots-Tag headers are separate from robots.txt. Use an HTML audit for the tags.',
      ),
      unavailable(
        'ACTUAL_CRAWLER_BEHAVIOUR',
        'Whether crawlers comply, crawl or index',
        'A rule is a request. This check cannot observe firewalls, crawler visits, indexing or citations.',
      ),
    ],
  };
}

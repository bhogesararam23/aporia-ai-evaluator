/**
 * robots.txt parsing and rule evaluation, following RFC 9309.
 *
 * Works only on text the operator supplies: nothing here fetches a file, so a result describes *that text*
 * and never the site's live policy. A robots rule is also a request to crawlers, not access control, so
 * "allowed" means "not asked to stay away" and never "crawled", "indexed" or "cited".
 */

/** RFC 9309 §2.5: a crawler must parse at least this much, and may ignore the rest. */
export const ROBOTS_PARSE_LIMIT_BYTES = 500 * 1024;

export interface RobotsRule {
  readonly type: 'ALLOW' | 'DISALLOW';
  /** The path pattern as written, trimmed. An empty pattern matches nothing. */
  readonly pattern: string;
  readonly line: number;
}

export interface RobotsGroup {
  /** Product tokens this group names, lower-cased. `*` is the catch-all group. */
  readonly agents: readonly string[];
  readonly rules: readonly RobotsRule[];
  readonly line: number;
}

export type RobotsNoteCode =
  | 'RULE_OUTSIDE_GROUP'
  | 'UNKNOWN_DIRECTIVE'
  | 'MISSING_COLON'
  | 'NON_STANDARD_DIRECTIVE'
  | 'UNANCHORED_PATTERN'
  | 'EMPTY_USER_AGENT';

export interface RobotsNote {
  readonly code: RobotsNoteCode;
  readonly line: number;
  readonly text: string;
}

export interface RobotsFile {
  readonly groups: readonly RobotsGroup[];
  readonly sitemaps: readonly { readonly url: string; readonly line: number }[];
  readonly notes: readonly RobotsNote[];
  readonly byteLength: number;
  /** True when the text runs past the size a crawler has to read, so later rules may be ignored. */
  readonly exceedsParseLimit: boolean;
}

export type RobotsGroupMatch = 'NAMED' | 'WILDCARD' | 'NONE';

export interface RobotsDecision {
  readonly allowed: boolean;
  readonly groupMatch: RobotsGroupMatch;
  /** The rule that decided it, or `null` when no rule matched and the default (allowed) applies. */
  readonly rule: RobotsRule | null;
}

/** Directives some crawlers read but RFC 9309 does not define. Reported, never applied. */
const NON_STANDARD = new Set(['crawl-delay', 'host', 'noindex', 'clean-param', 'request-rate']);

function truncateUtf8(text: string, maxBytes: number): string {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.byteLength <= maxBytes) {
    return text;
  }
  // Cut at the last complete line inside the limit, so half a rule is never read as a different rule.
  const slice = bytes.subarray(0, maxBytes);
  const lastBreak = Math.max(slice.lastIndexOf(0x0a), slice.lastIndexOf(0x0d));
  return slice.subarray(0, Math.max(lastBreak, 0)).toString('utf8');
}

/** The product token of a user-agent value: `ExampleBot/2.1 (+https://…)` names `examplebot`. */
export function productToken(value: string): string {
  return (value.trim().split(/[\s/]/)[0] ?? '').toLowerCase();
}

export function parseRobots(source: string): RobotsFile {
  const byteLength = Buffer.byteLength(source, 'utf8');
  const text = truncateUtf8(source, ROBOTS_PARSE_LIMIT_BYTES).replace(/^\uFEFF/, '');
  const groups: { agents: string[]; rules: RobotsRule[]; line: number }[] = [];
  const sitemaps: { url: string; line: number }[] = [];
  const notes: RobotsNote[] = [];
  let current: { agents: string[]; rules: RobotsRule[]; line: number } | null = null;

  for (const [index, rawLine] of text.split(/\r\n|\r|\n/).entries()) {
    const line = index + 1;
    const content = (rawLine.split('#')[0] ?? '').trim();
    if (content === '') {
      continue;
    }
    const note = (code: RobotsNoteCode): void => {
      notes.push({ code, line, text: content.slice(0, 200) });
    };
    const colon = content.indexOf(':');
    if (colon === -1) {
      note('MISSING_COLON');
      continue;
    }
    const key = content.slice(0, colon).trim().toLowerCase();
    const value = content.slice(colon + 1).trim();

    if (key === 'user-agent') {
      const token = productToken(value);
      if (token === '') {
        note('EMPTY_USER_AGENT');
        continue;
      }
      // Consecutive user-agent lines share one group; the first rule closes the list of names.
      if (current === null || current.rules.length > 0) {
        current = { agents: [], rules: [], line };
        groups.push(current);
      }
      current.agents.push(token);
    } else if (key === 'allow' || key === 'disallow') {
      if (current === null) {
        note('RULE_OUTSIDE_GROUP');
        continue;
      }
      if (value !== '' && !value.startsWith('/') && !value.startsWith('*')) {
        note('UNANCHORED_PATTERN');
      }
      current.rules.push({ type: key === 'allow' ? 'ALLOW' : 'DISALLOW', pattern: value, line });
    } else if (key === 'sitemap') {
      // Not part of any group: RFC 9309 §2.2.4 says other records must not interfere with the groups.
      sitemaps.push({ url: value, line });
    } else {
      note(NON_STANDARD.has(key) ? 'NON_STANDARD_DIRECTIVE' : 'UNKNOWN_DIRECTIVE');
    }
  }
  return {
    groups,
    sitemaps,
    notes,
    byteLength,
    exceedsParseLimit: byteLength > ROBOTS_PARSE_LIMIT_BYTES,
  };
}

const UNRESERVED = /[A-Za-z0-9\-._~]/;

/**
 * Bring a path to one spelling before comparing it (RFC 9309 §2.2.2).
 *
 * Characters outside US-ASCII are percent-encoded, an encoded *unreserved* character is decoded, and any other
 * escape keeps its meaning with upper-case hex. `%2F` therefore never becomes a path separator.
 */
export function normaliseRobotsPath(path: string): string {
  let output = '';
  for (let index = 0; index < path.length;) {
    const escape = /^%([0-9A-Fa-f]{2})/.exec(path.slice(index, index + 3));
    if (escape !== null) {
      const character = String.fromCharCode(Number.parseInt(escape[1] ?? '', 16));
      output += UNRESERVED.test(character) ? character : escape[0].toUpperCase();
      index += 3;
      continue;
    }
    const codePoint = path.codePointAt(index) ?? 0;
    const character = String.fromCodePoint(codePoint);
    if (codePoint > 0x7e || codePoint <= 0x20) {
      for (const byte of Buffer.from(character, 'utf8')) {
        output += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
      }
    } else {
      output += character;
    }
    index += character.length;
  }
  return output;
}

/**
 * Whether a normalised pattern matches the start of a normalised path.
 *
 * `*` matches any run of characters and a trailing `$` anchors the end. This is a greedy scan over the literal
 * parts rather than a regular expression, because the pattern is untrusted text: a compiled pattern with many
 * wildcards can take exponential time, and this cannot.
 */
export function robotsPatternMatches(pattern: string, path: string): boolean {
  if (pattern === '') {
    return false;
  }
  const anchored = pattern.endsWith('$');
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split('*');
  const first = parts[0] ?? '';
  if (!path.startsWith(first)) {
    return false;
  }
  if (parts.length === 1) {
    return !anchored || path.length === first.length;
  }
  let position = first.length;
  for (const part of parts.slice(1, -1)) {
    const found = path.indexOf(part, position);
    if (found === -1) {
      return false;
    }
    position = found + part.length;
  }
  const last = parts[parts.length - 1] ?? '';
  return anchored
    ? path.length - last.length >= position && path.endsWith(last)
    : path.indexOf(last, position) !== -1;
}

/** The rules that apply to one crawler: every group naming it, else every `*` group, else none. */
export function rulesForAgent(
  file: RobotsFile,
  agent: string,
): { readonly match: RobotsGroupMatch; readonly rules: readonly RobotsRule[] } {
  const token = productToken(agent);
  const named = file.groups.filter((group) => group.agents.includes(token));
  if (named.length > 0 && token !== '*') {
    return { match: 'NAMED', rules: named.flatMap((group) => group.rules) };
  }
  const wildcard = file.groups.filter((group) => group.agents.includes('*'));
  return wildcard.length > 0
    ? { match: 'WILDCARD', rules: wildcard.flatMap((group) => group.rules) }
    : { match: 'NONE', rules: [] };
}

/** Decide one path for one crawler: the most specific matching rule wins, and `Allow` wins a tie. */
export function evaluateRobots(file: RobotsFile, agent: string, path: string): RobotsDecision {
  const { match, rules } = rulesForAgent(file, agent);
  const target = normaliseRobotsPath(path === '' ? '/' : path);
  if (target === '/robots.txt') {
    // RFC 9309 §2.2.2: the file itself is implicitly allowed.
    return { allowed: true, groupMatch: match, rule: null };
  }
  let winner: { rule: RobotsRule; length: number } | null = null;
  for (const rule of rules) {
    const pattern = normaliseRobotsPath(rule.pattern);
    if (!robotsPatternMatches(pattern, target)) {
      continue;
    }
    if (
      winner === null ||
      pattern.length > winner.length ||
      (pattern.length === winner.length && rule.type === 'ALLOW' && winner.rule.type === 'DISALLOW')
    ) {
      winner = { rule, length: pattern.length };
    }
  }
  return {
    allowed: winner === null || winner.rule.type === 'ALLOW',
    groupMatch: match,
    rule: winner?.rule ?? null,
  };
}

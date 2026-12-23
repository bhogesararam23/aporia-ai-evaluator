/**
 * Sources that may be one source recorded twice.
 *
 * The evidence rule recognises one source by its address alone. The same article under two addresses still looks like two
 * sources agreeing. This only points out the possibility to the person reviewing: it merges nothing and changes no conclusion, because two pages can
 * share a sentence for good reasons.
 */
import { citationIdentity } from './citationSources.ts';

export type DuplicateSign = 'SAME_ADDRESS' | 'SAME_EXCERPT';

export const DUPLICATE_SIGN_LABELS: Record<DuplicateSign, string> = {
  SAME_ADDRESS: 'the same address',
  SAME_EXCERPT: 'a word-for-word identical excerpt',
};

export interface PossibleDuplicate {
  readonly sourceId: string;
  readonly signs: readonly DuplicateSign[];
}

/** Shorter excerpts, such as a date or a name, are the same in unrelated sources all the time. */
const MIN_EXCERPT_LENGTH = 40;

function excerptIdentity(excerpt: string): string | null {
  const text = excerpt.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
  return text.length < MIN_EXCERPT_LENGTH ? null : text;
}

/** For each source that shares a sign with another: which others, and what they share. */
export function possibleDuplicates(
  sources: readonly { readonly id: string; readonly canonicalUri: string | null }[],
  excerpts: readonly { readonly sourceId: string; readonly excerpt: string }[],
): Map<string, PossibleDuplicate[]> {
  const found = new Map<string, Map<string, Set<DuplicateSign>>>();
  const link = (group: ReadonlySet<string>, sign: DuplicateSign): void => {
    for (const left of group) {
      for (const right of group) {
        if (left !== right) {
          const others = found.get(left) ?? new Map<string, Set<DuplicateSign>>();
          others.set(right, (others.get(right) ?? new Set<DuplicateSign>()).add(sign));
          found.set(left, others);
        }
      }
    }
  };
  const collect = (entries: Iterable<readonly [string | null, string]>): Set<string>[] => {
    const groups = new Map<string, Set<string>>();
    for (const [key, sourceId] of entries) {
      if (key !== null) {
        groups.set(key, (groups.get(key) ?? new Set<string>()).add(sourceId));
      }
    }
    return [...groups.values()];
  };
  const addresses = sources.map(
    (source) =>
      [
        source.canonicalUri === null ? null : citationIdentity(source.canonicalUri),
        source.id,
      ] as const,
  );
  for (const group of collect(addresses)) {
    link(group, 'SAME_ADDRESS');
  }
  const texts = excerpts.map((entry) => [excerptIdentity(entry.excerpt), entry.sourceId] as const);
  for (const group of collect(texts)) {
    link(group, 'SAME_EXCERPT');
  }
  return new Map(
    [...found].map(([sourceId, others]) => [
      sourceId,
      [...others].map(([other, signs]) => ({ sourceId: other, signs: [...signs] })),
    ]),
  );
}

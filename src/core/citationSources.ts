/**
 * Matching a cited URL to a source the operator has already recorded.
 *
 * A match is a *suggestion*. Two addresses that normalise to one identity are the same document by the same rule
 * `evidence-aggregation-v2` uses (ADR-025), but whether an answer really relied on that document is a reviewer's
 * judgement, so nothing here records a link or changes a metric.
 */
import { underlyingSourceIdentity } from './evidence.ts';

export const CITATION_LINK_BASES = ['SAME_DOCUMENT', 'REVIEWER_JUDGEMENT'] as const;
export type CitationLinkBasis = (typeof CITATION_LINK_BASES)[number];

export const CITATION_LINK_BASIS_LABELS: Record<CitationLinkBasis, string> = {
  SAME_DOCUMENT: 'The addresses identify the same document',
  REVIEWER_JUDGEMENT: 'The reviewer judged them to be the same material',
};

export interface SourceCandidate {
  readonly id: string;
  readonly title: string;
  readonly canonicalUri: string | null;
}

export type SourceMatchStrength = 'SAME_DOCUMENT' | 'SAME_SITE';

export interface SourceSuggestion {
  readonly source: SourceCandidate;
  readonly strength: SourceMatchStrength;
}

/** The normalised address of a cited page, or `null` when it is not a usable web address. */
export function citationIdentity(url: string): string | null {
  const identity = underlyingSourceIdentity({ sourceId: '', canonicalUri: url });
  return /^uri:https?:/.test(identity) ? identity.slice('uri:'.length) : null;
}

/** The host a citation points at, without a leading `www.`; used to group, never to judge. */
export function citationHost(url: string): string | null {
  const identity = citationIdentity(url);
  return identity === null ? null : new URL(identity).host;
}

/**
 * Sources that could be what a citation points at, strongest first.
 *
 * `http` and `https` versions are treated as the same document here, unlike the corroboration rule: this only orders
 * suggestions for a person, while that rule changes a count, so it must stay the stricter of the two.
 */
export function suggestSources(
  citationUrl: string,
  sources: readonly SourceCandidate[],
): SourceSuggestion[] {
  const target = citationIdentity(citationUrl);
  const host = citationHost(citationUrl);
  if (target === null || host === null) {
    return [];
  }
  const withoutScheme = (value: string): string => value.replace(/^https?:/, '');
  const suggestions: SourceSuggestion[] = [];
  for (const source of sources) {
    if (source.canonicalUri === null) {
      continue;
    }
    const identity = citationIdentity(source.canonicalUri);
    if (identity === null) {
      continue;
    }
    if (withoutScheme(identity) === withoutScheme(target)) {
      suggestions.push({ source, strength: 'SAME_DOCUMENT' });
    } else if (citationHost(source.canonicalUri) === host) {
      suggestions.push({ source, strength: 'SAME_SITE' });
    }
  }
  const rank: Record<SourceMatchStrength, number> = { SAME_DOCUMENT: 0, SAME_SITE: 1 };
  return suggestions.sort(
    (left, right) =>
      rank[left.strength] - rank[right.strength] ||
      (left.source.id < right.source.id ? -1 : left.source.id > right.source.id ? 1 : 0),
  );
}

export interface CitedPage<T> {
  /** The normalised address, or the text as captured when it is not a usable address. */
  readonly identity: string;
  readonly host: string | null;
  readonly citations: readonly T[];
}

/** Group citations that point at one page, most cited first, then by address so the order is stable. */
export function groupCitations<T extends { readonly url: string }>(
  citations: readonly T[],
): CitedPage<T>[] {
  const groups = new Map<string, { host: string | null; citations: T[] }>();
  for (const citation of citations) {
    const identity = citationIdentity(citation.url) ?? citation.url;
    const group = groups.get(identity) ?? { host: citationHost(citation.url), citations: [] };
    group.citations.push(citation);
    groups.set(identity, group);
  }
  return [...groups.entries()]
    .map(([identity, group]) => ({ identity, ...group }))
    .sort(
      (left, right) =>
        right.citations.length - left.citations.length ||
        (left.identity < right.identity ? -1 : left.identity > right.identity ? 1 : 0),
    );
}

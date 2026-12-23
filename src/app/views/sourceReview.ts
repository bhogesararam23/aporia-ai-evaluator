import {
  needsAttention,
  SOURCE_CHECK_OUTCOME_LABELS,
  type SourceCheckOutcome,
} from '../../core/sourceReview.ts';
import type { DatabaseSync } from 'node:sqlite';
import {
  DUPLICATE_SIGN_LABELS,
  possibleDuplicates,
  type PossibleDuplicate,
} from '../../core/duplicateSources.ts';
import {
  listSourceExcerpts,
  listSources,
  type SourceRecord,
} from '../../persistence/repositories/evidence.ts';
import { statusBadge } from './components.ts';
import { html, type Html } from './html.ts';

/** Which sources of a project may be one source recorded twice, with the records to name them by. */
export function projectDuplicates(
  db: DatabaseSync,
  projectId: string,
): {
  readonly sources: Map<string, SourceRecord>;
  readonly found: Map<string, PossibleDuplicate[]>;
} {
  const sources = listSources(db, projectId);
  return {
    sources: new Map(sources.map((source) => [source.id, source])),
    found: possibleDuplicates(sources, listSourceExcerpts(db, projectId)),
  };
}

export function duplicateList(
  projectId: string,
  sources: ReadonlyMap<string, SourceRecord>,
  duplicates: readonly PossibleDuplicate[],
): Html {
  return html`<ul>
    ${duplicates.map(
      (entry) => html`
        <li>
          <a href="/projects/${projectId}/sources/${entry.sourceId}"
            >${sources.get(entry.sourceId)?.title ?? entry.sourceId}</a
          >
          has ${entry.signs.map((sign) => DUPLICATE_SIGN_LABELS[sign]).join(' and ')}
        </li>
      `,
    )}
  </ul>`;
}

export function sourceCheckBadge(outcome: SourceCheckOutcome): Html {
  const tone = outcome === 'UNCHANGED' ? 'good' : needsAttention(outcome) ? 'warn' : 'neutral';
  return statusBadge(SOURCE_CHECK_OUTCOME_LABELS[outcome], tone);
}

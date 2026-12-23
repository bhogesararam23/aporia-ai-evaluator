import type { DatabaseSync } from 'node:sqlite';
import { matchRecord, searchWords, type SearchExcerpt } from '../../core/textSearch.ts';
import { stringValue } from '../rows.ts';

export const SEARCH_KINDS = [
  'ENTITY',
  'CLAIM',
  'PROPOSITION',
  'SOURCE',
  'EVIDENCE',
  'QUERY',
  'RUN',
  'ANSWER',
  'CITATION',
  'HTML_AUDIT',
  'CRAWLER_POLICY',
  'FINDING',
  'DISPUTE',
  'ACHIEVEMENT',
  'REPORT',
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const SEARCH_KIND_LABELS: Record<SearchKind, string> = {
  ENTITY: 'Entities',
  CLAIM: 'Claims',
  PROPOSITION: 'Propositions',
  SOURCE: 'Sources',
  EVIDENCE: 'Evidence',
  QUERY: 'Questions',
  RUN: 'Runs',
  ANSWER: 'Captured answers',
  CITATION: 'Citations',
  HTML_AUDIT: 'HTML audits',
  CRAWLER_POLICY: 'Crawler-policy checks',
  FINDING: 'Findings',
  DISPUTE: 'Disputes',
  ACHIEVEMENT: 'Achievements',
  REPORT: 'Reports',
};

interface SearchSource {
  /** `path` is the page to open; every other column is searched, in order, and the first names the result. */
  readonly sql: string;
}

/**
 * What is searched and where a result leads. Only current text: superseded claim revisions and voided captures stay in
 * the history but are not offered as results, because a result reads as something the project currently says.
 */
const SOURCES: Record<SearchKind, SearchSource> = {
  ENTITY: {
    sql: `SELECT 'entities' AS path, canonical_name, alternate_names_json, notes
      FROM entities WHERE project_id = ? ORDER BY rowid DESC`,
  },
  CLAIM: {
    sql: `SELECT 'claims/' || c.id AS path, r.text, r.intended_meaning, r.time_scope, r.source_url
      FROM claims c JOIN claim_revisions r ON r.id = c.current_revision_id
      WHERE c.project_id = ? ORDER BY c.rowid DESC`,
  },
  PROPOSITION: {
    sql: `SELECT 'claims/' || c.id AS path, p.text, p.conditions, p.evidence_requirements,
        p.ambiguity_notes
      FROM propositions p JOIN claims c ON c.current_revision_id = p.claim_revision_id
      WHERE c.project_id = ? ORDER BY p.rowid DESC`,
  },
  SOURCE: {
    sql: `SELECT 'sources/' || id AS path, title, author, publisher, canonical_uri, notes
      FROM sources WHERE project_id = ? ORDER BY rowid DESC`,
  },
  EVIDENCE: {
    sql: `SELECT DISTINCT 'claims/' || c.id AS path, e.excerpt, e.locator, s.title
      FROM evidence_items e
      JOIN sources s ON s.id = e.source_id
      JOIN evidence_relationships l ON l.evidence_id = e.id AND l.superseded_by IS NULL
      JOIN propositions p ON p.id = l.proposition_id
      JOIN claims c ON c.current_revision_id = p.claim_revision_id
      WHERE e.project_id = ? ORDER BY e.rowid DESC`,
  },
  QUERY: {
    sql: `SELECT 'query-sets/' || s.id AS path, q.text, q.expected_elements, s.name
      FROM queries q JOIN query_sets s ON s.id = q.query_set_id
      WHERE s.project_id = ? ORDER BY q.rowid DESC`,
  },
  RUN: {
    sql: `SELECT 'runs/' || id AS path, name, provider_label, model_label, conditions, notes
      FROM runs WHERE project_id = ? ORDER BY rowid DESC`,
  },
  ANSWER: {
    sql: `SELECT 'runs/' || r.id AS path, o.answer_text, o.query_text_snapshot
      FROM observations o JOIN runs r ON r.id = o.run_id
      WHERE r.project_id = ? AND o.voided_at IS NULL AND o.answer_text IS NOT NULL
        AND r.status <> 'CANCELLED'
      ORDER BY o.rowid DESC`,
  },
  CITATION: {
    sql: `SELECT 'citations/' || c.id AS path, c.url, c.title, c.snippet
      FROM citations c JOIN observations o ON o.id = c.observation_id
      JOIN runs r ON r.id = o.run_id
      WHERE r.project_id = ? AND c.voided_at IS NULL AND o.voided_at IS NULL
        AND r.status <> 'CANCELLED'
      ORDER BY c.rowid DESC`,
  },
  HTML_AUDIT: {
    sql: `SELECT 'audits/' || id AS path, label, input_filename
      FROM website_audits WHERE project_id = ? ORDER BY rowid DESC`,
  },
  CRAWLER_POLICY: {
    sql: `SELECT 'crawler-policy/' || id AS path, label, site_url
      FROM site_policy_audits WHERE project_id = ? ORDER BY rowid DESC`,
  },
  FINDING: {
    sql: `SELECT 'findings/' || id AS path, title, observed_issue, supporting_evidence,
        recommended_action
      FROM remediation_findings WHERE project_id = ? ORDER BY rowid DESC`,
  },
  DISPUTE: {
    sql: `SELECT 'disputes/' || id AS path, challenged_statement, grounds, supporting_material
      FROM disputes WHERE project_id = ? ORDER BY rowid DESC`,
  },
  ACHIEVEMENT: {
    sql: `SELECT 'achievements/' || a.id AS path, r.title, r.summary, r.project_name
      FROM achievements a JOIN achievement_revisions r ON r.id = a.current_revision_id
      WHERE a.project_id = ? ORDER BY a.rowid DESC`,
  },
  REPORT: {
    sql: `SELECT 'reports/' || id AS path, title
      FROM reports WHERE project_id = ? ORDER BY rowid DESC`,
  },
};

export interface SearchResult {
  /** Relative to the project, e.g. `claims/clm_…`. */
  readonly path: string;
  readonly title: string;
  readonly excerpt: SearchExcerpt;
}

export interface SearchGroup {
  readonly kind: SearchKind;
  readonly total: number;
  /** At most `limit` of them, newest first. */
  readonly results: readonly SearchResult[];
}

/** Every kind with at least one match, in a fixed order. Reads one kind at a time and keeps only the matches. */
export function searchProject(
  db: DatabaseSync,
  projectId: string,
  query: string,
  limit: number,
): SearchGroup[] {
  const words = searchWords(query);
  if (words.length === 0) {
    return [];
  }
  return SEARCH_KINDS.flatMap((kind) => {
    const results: SearchResult[] = [];
    let total = 0;
    for (const row of db.prepare(SOURCES[kind].sql).iterate(projectId)) {
      const fields = Object.entries(row)
        .filter(([column, value]) => column !== 'path' && typeof value === 'string')
        .map(([, value]) => value as string);
      const excerpt = matchRecord(fields, words);
      if (excerpt !== null) {
        total += 1;
        if (results.length < limit) {
          results.push({ path: stringValue(row, 'path'), title: fields[0] ?? '', excerpt });
        }
      }
    }
    return total === 0 ? [] : [{ kind, total, results }];
  });
}

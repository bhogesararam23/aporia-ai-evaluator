import type { DatabaseSync } from 'node:sqlite';
import type { CitationLinkBasis } from '../../core/citationSources.ts';
import type { RunStatus } from '../../core/vocabulary.ts';
import { AppError } from '../../errors.ts';
import { appendAuditEvent } from '../audit.ts';
import { withTransaction } from '../db.ts';
import { newId } from '../ids.ts';
import { numberValue, nullableStringValue, stringValue, type Row } from '../rows.ts';
import type { WriteContext } from './context.ts';

export interface CitationSourceLink {
  readonly id: string;
  readonly citationId: string;
  readonly sourceId: string;
  readonly basis: CitationLinkBasis;
  readonly note: string | null;
  readonly reviewer: string;
  readonly createdAt: string;
  readonly withdrawnAt: string | null;
  readonly withdrawnReason: string | null;
}

/** One cited page as an answer showed it, with where it came from and what it is linked to. */
export interface ProjectCitation {
  readonly id: string;
  readonly url: string;
  readonly title: string | null;
  readonly targetOwned: boolean;
  readonly runId: string;
  readonly runName: string;
  readonly runStatus: RunStatus;
  readonly providerLabel: string;
  readonly observationId: string;
  readonly queryText: string;
  readonly capturedAt: string;
  readonly linkId: string | null;
  readonly sourceId: string | null;
  readonly sourceTitle: string | null;
}

export interface LinkCitationInput {
  readonly citationIds: readonly string[];
  readonly sourceId: string;
  readonly basis: CitationLinkBasis;
  readonly note: string | null;
  readonly reviewer: string;
}

function mapLink(row: Row): CitationSourceLink {
  return {
    id: stringValue(row, 'id'),
    citationId: stringValue(row, 'citation_id'),
    sourceId: stringValue(row, 'source_id'),
    basis: stringValue(row, 'basis') as CitationLinkBasis,
    note: nullableStringValue(row, 'note'),
    reviewer: stringValue(row, 'reviewer'),
    createdAt: stringValue(row, 'created_at'),
    withdrawnAt: nullableStringValue(row, 'withdrawn_at'),
    withdrawnReason: nullableStringValue(row, 'withdrawn_reason'),
  };
}

/**
 * Citations that count: not voided, in an observation that is not voided, in a run that was not cancelled.
 * The same exclusions the metrics apply, so a page listed here is one the project's figures also saw.
 */
export function listProjectCitations(db: DatabaseSync, projectId: string): ProjectCitation[] {
  return db
    .prepare(
      `SELECT c.id, c.url, c.title, c.target_owned, r.id AS run_id, r.name AS run_name, r.status AS run_status,
         r.provider_label, o.id AS observation_id, o.query_text_snapshot, o.captured_at,
         l.id AS link_id, l.source_id, s.title AS source_title
       FROM citations c
       JOIN observations o ON o.id = c.observation_id
       JOIN runs r ON r.id = o.run_id
       LEFT JOIN citation_source_links l ON l.citation_id = c.id AND l.withdrawn_at IS NULL
       LEFT JOIN sources s ON s.id = l.source_id
       WHERE r.project_id = ? AND r.status <> 'CANCELLED'
         AND o.voided_at IS NULL AND c.voided_at IS NULL
       ORDER BY o.captured_at DESC, c.observation_id, c.position`,
    )
    .all(projectId)
    .map((row) => ({
      id: stringValue(row, 'id'),
      url: stringValue(row, 'url'),
      title: nullableStringValue(row, 'title'),
      targetOwned: numberValue(row, 'target_owned') === 1,
      runId: stringValue(row, 'run_id'),
      runName: stringValue(row, 'run_name'),
      runStatus: stringValue(row, 'run_status') as RunStatus,
      providerLabel: stringValue(row, 'provider_label'),
      observationId: stringValue(row, 'observation_id'),
      queryText: stringValue(row, 'query_text_snapshot'),
      capturedAt: stringValue(row, 'captured_at'),
      linkId: nullableStringValue(row, 'link_id'),
      sourceId: nullableStringValue(row, 'source_id'),
      sourceTitle: nullableStringValue(row, 'source_title'),
    }));
}

/**
 * Link every named citation to one source, all or nothing.
 *
 * Already linked citations are refused rather than silently moved: withdrawing the earlier link is a separate act
 * with a reason, so the record shows that somebody changed their mind and why.
 */
export function linkCitationsToSource(
  db: DatabaseSync,
  projectId: string,
  input: LinkCitationInput,
  context: WriteContext,
): CitationSourceLink[] {
  return withTransaction(db, () => {
    const source = db
      .prepare('SELECT id FROM sources WHERE project_id = ? AND id = ?')
      .get(projectId, input.sourceId);
    if (source === undefined) {
      throw new AppError('NOT_FOUND', 'Source not found.');
    }
    const known = new Map(listProjectCitations(db, projectId).map((entry) => [entry.id, entry]));
    return [...new Set(input.citationIds)].map((citationId) => {
      const citation = known.get(citationId);
      if (citation === undefined) {
        throw new AppError('NOT_FOUND', 'Citation not found.');
      }
      if (citation.linkId !== null) {
        throw new AppError(
          'CONFLICT',
          'That citation is already linked. Withdraw the earlier link first.',
        );
      }
      const id = newId('csl');
      db.prepare(
        `INSERT INTO citation_source_links
          (id, project_id, citation_id, source_id, basis, note, reviewer, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        projectId,
        citationId,
        input.sourceId,
        input.basis,
        input.note,
        input.reviewer,
        context.at,
      );
      appendAuditEvent(db, {
        projectId,
        actor: context.actor,
        action: 'citation.source_linked',
        entityType: 'citation',
        entityId: citationId,
        details: { linkId: id, sourceId: input.sourceId, basis: input.basis },
        at: context.at,
      });
      const row = db.prepare('SELECT * FROM citation_source_links WHERE id = ?').get(id);
      if (row === undefined) {
        throw new AppError('INTERNAL_ERROR', 'The link could not be read after creation.');
      }
      return mapLink(row);
    });
  });
}

export function withdrawCitationSourceLink(
  db: DatabaseSync,
  projectId: string,
  linkId: string,
  reason: string,
  context: WriteContext,
): void {
  withTransaction(db, () => {
    const row = db
      .prepare('SELECT * FROM citation_source_links WHERE project_id = ? AND id = ?')
      .get(projectId, linkId);
    if (row === undefined) {
      throw new AppError('NOT_FOUND', 'Citation link not found.');
    }
    const link = mapLink(row);
    if (link.withdrawnAt !== null) {
      throw new AppError('CONFLICT', 'That link has already been withdrawn.');
    }
    db.prepare(
      'UPDATE citation_source_links SET withdrawn_at = ?, withdrawn_reason = ? WHERE id = ?',
    ).run(context.at, reason, linkId);
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'citation.source_link_withdrawn',
      entityType: 'citation',
      entityId: link.citationId,
      details: { linkId, sourceId: link.sourceId, reason },
      at: context.at,
    });
  });
}

/** Every link, withdrawn ones included, for the project export and history. */
export function listCitationSourceLinks(db: DatabaseSync, projectId: string): CitationSourceLink[] {
  return db
    .prepare('SELECT * FROM citation_source_links WHERE project_id = ? ORDER BY created_at, rowid')
    .all(projectId)
    .map(mapLink);
}

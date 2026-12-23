import type { DatabaseSync } from 'node:sqlite';
import type { SourceCheckOutcome } from '../../core/sourceReview.ts';
import { AppError } from '../../errors.ts';
import { appendAuditEvent } from '../audit.ts';
import { withTransaction } from '../db.ts';
import { newId } from '../ids.ts';
import { nullableStringValue, stringValue, type Row } from '../rows.ts';
import type { WriteContext } from './context.ts';

export interface SourceCheckRecord {
  readonly id: string;
  readonly sourceId: string;
  readonly outcome: SourceCheckOutcome;
  readonly note: string | null;
  readonly newUri: string | null;
  readonly checkedAt: string;
  readonly reviewer: string;
  readonly createdAt: string;
}

export interface SourceCheckInput {
  readonly outcome: SourceCheckOutcome;
  readonly note: string | null;
  readonly newUri: string | null;
  readonly checkedAt: string;
  readonly reviewer: string;
}

/** Where a source is relied on: one row per active relationship to a proposition of a claim's current revision. */
export interface SourceUse {
  readonly claimId: string;
  readonly claimText: string;
  readonly propositionText: string;
  readonly relation: string;
  readonly locator: string;
  readonly excerpt: string;
}

function mapCheck(row: Row): SourceCheckRecord {
  return {
    id: stringValue(row, 'id'),
    sourceId: stringValue(row, 'source_id'),
    outcome: stringValue(row, 'outcome') as SourceCheckOutcome,
    note: nullableStringValue(row, 'note'),
    newUri: nullableStringValue(row, 'new_uri'),
    checkedAt: stringValue(row, 'checked_at'),
    reviewer: stringValue(row, 'reviewer'),
    createdAt: stringValue(row, 'created_at'),
  };
}

/** Every check in a project, latest look first. */
export function listSourceChecks(db: DatabaseSync, projectId: string): SourceCheckRecord[] {
  return db
    .prepare(
      'SELECT * FROM source_checks WHERE project_id = ? ORDER BY checked_at DESC, rowid DESC',
    )
    .all(projectId)
    .map(mapCheck);
}

/** The latest check of each source that has one. */
export function latestSourceChecks(
  db: DatabaseSync,
  projectId: string,
): Map<string, SourceCheckRecord> {
  const latest = new Map<string, SourceCheckRecord>();
  for (const check of listSourceChecks(db, projectId)) {
    if (!latest.has(check.sourceId)) {
      latest.set(check.sourceId, check);
    }
  }
  return latest;
}

export function listSourceUses(db: DatabaseSync, projectId: string, sourceId: string): SourceUse[] {
  return db
    .prepare(
      `SELECT c.id AS claim_id, r.text AS claim_text, p.text AS proposition_text, l.relation,
         e.locator, e.excerpt
       FROM evidence_items e
       JOIN evidence_relationships l ON l.evidence_id = e.id AND l.superseded_by IS NULL
       JOIN propositions p ON p.id = l.proposition_id
       JOIN claim_revisions r ON r.id = p.claim_revision_id
       JOIN claims c ON c.current_revision_id = r.id
       WHERE e.project_id = ? AND e.source_id = ?
       ORDER BY c.rowid, p.ordinal, l.rowid`,
    )
    .all(projectId, sourceId)
    .map((row) => ({
      claimId: stringValue(row, 'claim_id'),
      claimText: stringValue(row, 'claim_text'),
      propositionText: stringValue(row, 'proposition_text'),
      relation: stringValue(row, 'relation'),
      locator: stringValue(row, 'locator'),
      excerpt: stringValue(row, 'excerpt'),
    }));
}

export function recordSourceCheck(
  db: DatabaseSync,
  projectId: string,
  sourceId: string,
  input: SourceCheckInput,
  context: WriteContext,
): SourceCheckRecord {
  return withTransaction(db, () => {
    const source = db
      .prepare('SELECT id FROM sources WHERE project_id = ? AND id = ?')
      .get(projectId, sourceId);
    if (source === undefined) {
      throw new AppError('NOT_FOUND', 'Source not found.');
    }
    const id = newId('sck');
    db.prepare(
      `INSERT INTO source_checks
        (id, project_id, source_id, outcome, note, new_uri, checked_at, reviewer, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      projectId,
      sourceId,
      input.outcome,
      input.note,
      input.newUri,
      input.checkedAt,
      input.reviewer,
      context.at,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'source.checked',
      entityType: 'source',
      entityId: sourceId,
      details: { checkId: id, outcome: input.outcome, checkedAt: input.checkedAt },
      at: context.at,
    });
    const row = db.prepare('SELECT * FROM source_checks WHERE id = ?').get(id);
    if (row === undefined) {
      throw new AppError('INTERNAL_ERROR', 'The check could not be read after creation.');
    }
    return mapCheck(row);
  });
}

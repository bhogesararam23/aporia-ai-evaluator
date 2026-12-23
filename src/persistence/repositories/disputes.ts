import type { DatabaseSync } from 'node:sqlite';
import {
  canTransitionDispute,
  DISPUTE_STATUS_LABELS,
  isDisputeDecision,
  isUnresolvedDispute,
  type DisputeOrigin,
  type DisputeStatus,
  type DisputeSubjectType,
} from '../../core/disputes.ts';
import { AppError } from '../../errors.ts';
import { appendAuditEvent } from '../audit.ts';
import { withTransaction } from '../db.ts';
import { newId } from '../ids.ts';
import { nullableStringValue, numberValue, stringValue, type Row } from '../rows.ts';
import type { WriteContext } from './context.ts';

export interface DisputeSubject {
  readonly type: DisputeSubjectType;
  readonly id: string;
  /** How the record reads now. */
  readonly label: string;
  /** The immutable revision this points at, for records that have revisions. */
  readonly revisionId: string | null;
}

export interface DisputeEventRecord {
  readonly id: string;
  readonly sequence: number;
  readonly status: DisputeStatus;
  readonly rationale: string | null;
  readonly evidenceConsidered: string | null;
  readonly conflictStatement: string | null;
  readonly reviewer: string;
  readonly createdAt: string;
}

export interface DisputeRecord {
  readonly id: string;
  readonly projectId: string;
  readonly referenceNumber: number;
  readonly subjectType: DisputeSubjectType;
  readonly subjectId: string;
  readonly subjectLabel: string;
  readonly subjectRevisionId: string | null;
  readonly challengedStatement: string;
  readonly grounds: string;
  readonly supportingMaterial: string | null;
  readonly origin: DisputeOrigin;
  readonly receivedAt: string;
  readonly recordedBy: string;
  readonly createdAt: string;
  readonly status: DisputeStatus;
  readonly events: readonly DisputeEventRecord[];
}

export interface DisputeInput {
  readonly subjectType: DisputeSubjectType;
  readonly subjectId: string;
  readonly challengedStatement: string;
  readonly grounds: string;
  readonly supportingMaterial: string | null;
  readonly origin: DisputeOrigin;
  readonly receivedAt: string;
}

export interface DisputeEventInput {
  readonly status: DisputeStatus;
  readonly rationale: string;
  readonly evidenceConsidered: string | null;
  readonly conflictStatement: string | null;
  readonly reviewer: string;
}

/** One query per kind of record. Every one is scoped to the project, so an id from another project finds nothing. */
const SUBJECT_QUERIES: Record<DisputeSubjectType, string> = {
  CLAIM: `SELECT r.text AS label, c.current_revision_id AS revision_id FROM claims c
    JOIN claim_revisions r ON r.id = c.current_revision_id WHERE c.project_id = ? AND c.id = ?`,
  ACHIEVEMENT: `SELECT r.title AS label, a.current_revision_id AS revision_id FROM achievements a
    JOIN achievement_revisions r ON r.id = a.current_revision_id
    WHERE a.project_id = ? AND a.id = ?`,
  SOURCE: `SELECT title AS label, NULL AS revision_id FROM sources WHERE project_id = ? AND id = ?`,
  RUN: `SELECT name AS label, NULL AS revision_id FROM runs WHERE project_id = ? AND id = ?`,
  FINDING: `SELECT title AS label, NULL AS revision_id FROM remediation_findings
    WHERE project_id = ? AND id = ?`,
  REPORT: `SELECT title AS label, NULL AS revision_id FROM reports WHERE project_id = ? AND id = ?`,
};

export function getDisputeSubject(
  db: DatabaseSync,
  projectId: string,
  type: DisputeSubjectType,
  id: string,
): DisputeSubject | null {
  const row = db.prepare(SUBJECT_QUERIES[type]).get(projectId, id);
  return row === undefined
    ? null
    : {
        type,
        id,
        label: stringValue(row, 'label'),
        revisionId: nullableStringValue(row, 'revision_id'),
      };
}

function mapEvent(row: Row): DisputeEventRecord {
  return {
    id: stringValue(row, 'id'),
    sequence: numberValue(row, 'sequence'),
    status: stringValue(row, 'status') as DisputeStatus,
    rationale: nullableStringValue(row, 'rationale'),
    evidenceConsidered: nullableStringValue(row, 'evidence_considered'),
    conflictStatement: nullableStringValue(row, 'conflict_statement'),
    reviewer: stringValue(row, 'reviewer'),
    createdAt: stringValue(row, 'created_at'),
  };
}

function mapDispute(row: Row, events: readonly DisputeEventRecord[]): DisputeRecord {
  const latest = events.at(-1);
  if (latest === undefined) {
    throw new AppError('INTERNAL_ERROR', 'A dispute has no recorded events.');
  }
  return {
    id: stringValue(row, 'id'),
    projectId: stringValue(row, 'project_id'),
    referenceNumber: numberValue(row, 'reference_number'),
    subjectType: stringValue(row, 'subject_type') as DisputeSubjectType,
    subjectId: stringValue(row, 'subject_id'),
    subjectLabel: stringValue(row, 'subject_label'),
    subjectRevisionId: nullableStringValue(row, 'subject_revision_id'),
    challengedStatement: stringValue(row, 'challenged_statement'),
    grounds: stringValue(row, 'grounds'),
    supportingMaterial: nullableStringValue(row, 'supporting_material'),
    origin: stringValue(row, 'origin') as DisputeOrigin,
    receivedAt: stringValue(row, 'received_at'),
    recordedBy: stringValue(row, 'recorded_by'),
    createdAt: stringValue(row, 'created_at'),
    status: latest.status,
    events,
  };
}

/** Every dispute in a project, newest first, with its whole history. Two queries whatever the count. */
export function listDisputes(db: DatabaseSync, projectId: string): DisputeRecord[] {
  const events = new Map<string, DisputeEventRecord[]>();
  for (const row of db
    .prepare('SELECT * FROM dispute_events WHERE project_id = ? ORDER BY dispute_id, sequence')
    .all(projectId)) {
    const disputeId = stringValue(row, 'dispute_id');
    const list = events.get(disputeId) ?? [];
    list.push(mapEvent(row));
    events.set(disputeId, list);
  }
  return db
    .prepare('SELECT * FROM disputes WHERE project_id = ? ORDER BY reference_number DESC')
    .all(projectId)
    .map((row) => mapDispute(row, events.get(stringValue(row, 'id')) ?? []));
}

export function getDispute(
  db: DatabaseSync,
  projectId: string,
  disputeId: string,
): DisputeRecord | null {
  return listDisputes(db, projectId).find((entry) => entry.id === disputeId) ?? null;
}

export function listSubjectDisputes(
  db: DatabaseSync,
  projectId: string,
  type: DisputeSubjectType,
  subjectId: string,
): DisputeRecord[] {
  return listDisputes(db, projectId).filter(
    (entry) => entry.subjectType === type && entry.subjectId === subjectId,
  );
}

/**
 * Unresolved challenges that touch an achievement: to the record itself, or to a claim its current revision states.
 * Approving or exporting while one is open would present contested content as settled.
 */
export function unresolvedAchievementDisputes(
  db: DatabaseSync,
  projectId: string,
  achievementId: string,
): DisputeRecord[] {
  const claimIds = new Set(
    db
      .prepare(
        `SELECT ac.claim_id FROM achievement_claims ac
         JOIN achievements a ON a.current_revision_id = ac.revision_id
         WHERE a.project_id = ? AND a.id = ? AND ac.claim_id IS NOT NULL`,
      )
      .all(projectId, achievementId)
      .map((row) => stringValue(row, 'claim_id')),
  );
  return listDisputes(db, projectId).filter(
    (entry) =>
      isUnresolvedDispute(entry.status) &&
      ((entry.subjectType === 'ACHIEVEMENT' && entry.subjectId === achievementId) ||
        (entry.subjectType === 'CLAIM' && claimIds.has(entry.subjectId))),
  );
}

/** Refuses an approval or export while a challenge that touches the achievement is undecided (ADR-032). */
export function assertAchievementUndisputed(
  db: DatabaseSync,
  projectId: string,
  achievementId: string,
): void {
  const open = unresolvedAchievementDisputes(db, projectId, achievementId);
  if (open.length > 0) {
    throw new AppError(
      'CONFLICT',
      `Dispute ${open.map((entry) => entry.referenceNumber).join(', ')} is unresolved. Decide it before approving or exporting this record.`,
    );
  }
}

export function createDispute(
  db: DatabaseSync,
  projectId: string,
  input: DisputeInput,
  context: WriteContext,
): DisputeRecord {
  return withTransaction(db, () => {
    const subject = getDisputeSubject(db, projectId, input.subjectType, input.subjectId);
    if (subject === null) {
      throw new AppError('NOT_FOUND', 'The record being challenged was not found.');
    }
    const highest = db
      .prepare(
        'SELECT COALESCE(MAX(reference_number), 0) AS highest FROM disputes WHERE project_id = ?',
      )
      .get(projectId);
    const referenceNumber = (highest === undefined ? 0 : numberValue(highest, 'highest')) + 1;
    const id = newId('dsp');
    db.prepare(
      `INSERT INTO disputes
        (id, project_id, reference_number, subject_type, subject_id, subject_label,
         subject_revision_id, challenged_statement, grounds, supporting_material, origin,
         received_at, recorded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      projectId,
      referenceNumber,
      subject.type,
      subject.id,
      subject.label,
      subject.revisionId,
      input.challengedStatement,
      input.grounds,
      input.supportingMaterial,
      input.origin,
      input.receivedAt,
      context.actor,
      context.at,
    );
    insertEvent(
      db,
      projectId,
      id,
      1,
      {
        status: 'OPEN',
        rationale: null,
        evidenceConsidered: null,
        conflictStatement: null,
        reviewer: context.actor,
      },
      context.at,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'dispute.recorded',
      entityType: 'dispute',
      entityId: id,
      details: { referenceNumber, subjectType: subject.type, subjectId: subject.id },
      at: context.at,
    });
    return requireDispute(db, projectId, id);
  });
}

function insertEvent(
  db: DatabaseSync,
  projectId: string,
  disputeId: string,
  sequence: number,
  input: Omit<DisputeEventInput, 'rationale'> & { readonly rationale: string | null },
  at: string,
): void {
  db.prepare(
    `INSERT INTO dispute_events
      (id, project_id, dispute_id, sequence, status, rationale, evidence_considered,
       conflict_statement, reviewer, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    newId('dse'),
    projectId,
    disputeId,
    sequence,
    input.status,
    input.rationale,
    input.evidenceConsidered,
    input.conflictStatement,
    input.reviewer,
    at,
  );
}

function requireDispute(db: DatabaseSync, projectId: string, disputeId: string): DisputeRecord {
  const dispute = getDispute(db, projectId, disputeId);
  if (dispute === null) {
    throw new AppError('NOT_FOUND', 'Dispute not found.');
  }
  return dispute;
}

export function recordDisputeEvent(
  db: DatabaseSync,
  projectId: string,
  disputeId: string,
  input: DisputeEventInput,
  context: WriteContext,
): DisputeRecord {
  return withTransaction(db, () => {
    const dispute = requireDispute(db, projectId, disputeId);
    if (!canTransitionDispute(dispute.status, input.status)) {
      throw new AppError(
        'CONFLICT',
        `A dispute that is “${DISPUTE_STATUS_LABELS[dispute.status]}” cannot become “${DISPUTE_STATUS_LABELS[input.status]}”.`,
      );
    }
    if (
      isDisputeDecision(input.status) &&
      (input.conflictStatement === null || input.evidenceConsidered === null)
    ) {
      throw new AppError(
        'INVALID_INPUT',
        'A decision needs the evidence considered and a conflict-of-interest statement.',
      );
    }
    insertEvent(db, projectId, disputeId, dispute.events.length + 1, input, context.at);
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'dispute.status_changed',
      entityType: 'dispute',
      entityId: disputeId,
      details: { from: dispute.status, to: input.status, reviewer: input.reviewer },
      at: context.at,
    });
    return requireDispute(db, projectId, disputeId);
  });
}

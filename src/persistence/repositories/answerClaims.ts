import type { DatabaseSync } from 'node:sqlite';
import type {
  AnswerClaimAssessmentInput,
  AnswerClaimDraftInput,
  ClaimCitationLinkInput,
  ClaimPropositionLinkInput,
} from '../../core/answerClaimInputs.ts';
import {
  validateAnswerClaimAssessmentInput,
  validateClaimCitationLinkInput,
  validateClaimPropositionLinkInput,
} from '../../core/answerClaimInputs.ts';
import type {
  AnswerOffsetBasis,
  AnswerStatementKind,
  ClaimAttributionLabel,
  ClaimCitationSupportLabel,
  ClaimDimension,
  ClaimFidelityLabel,
  ClaimPropositionRelation,
  ClaimRelevance,
} from '../../core/answerClaims.ts';
import {
  ANSWER_CLAIM_VERSIONS,
  isClaimAttributionLabel,
  isClaimFidelityLabel,
} from '../../core/answerClaims.ts';
import type { ValidationResult } from '../../core/validation.ts';
import { AppError } from '../../errors.ts';
import { appendAuditEvent } from '../audit.ts';
import { withTransaction } from '../db.ts';
import { newId } from '../ids.ts';
import {
  booleanValue,
  jsonValue,
  nullableStringValue,
  numberValue,
  stringValue,
  type Row,
} from '../rows.ts';
import type { WriteContext } from './context.ts';

export interface ClaimPropositionLinkRecord {
  readonly id: string;
  readonly claimRevisionId: string;
  readonly propositionId: string;
  readonly relation: ClaimPropositionRelation;
  readonly rationale: string;
  readonly reviewer: string;
  readonly createdAt: string;
  readonly supersededBy: string | null;
  readonly supersededAt: string | null;
}

export interface ClaimCitationLinkRecord {
  readonly id: string;
  readonly claimRevisionId: string;
  readonly citationId: string;
  readonly support: ClaimCitationSupportLabel;
  readonly rationale: string;
  readonly reviewer: string;
  readonly createdAt: string;
  readonly supersededBy: string | null;
  readonly supersededAt: string | null;
}

export interface AnswerClaimRevisionRecord {
  readonly id: string;
  readonly revision: number;
  readonly quoteText: string;
  readonly statementKind: AnswerStatementKind;
  readonly offsetBasis: AnswerOffsetBasis;
  readonly startOffset: number | null;
  readonly endOffset: number | null;
  readonly relevance: ClaimRelevance;
  readonly paraphrase: string | null;
  readonly note: string | null;
  readonly supersedesRevisionId: string | null;
  readonly decompositionVersion: string;
  readonly createdBy: string;
  readonly createdAt: string;
}

export interface AnswerClaimAssessmentRecord {
  readonly id: string;
  readonly claimRevisionId: string;
  readonly dimension: ClaimDimension;
  readonly version: number;
  readonly label: string;
  readonly rationale: string;
  readonly reviewer: string;
  readonly attributionSubject: string | null;
  readonly attributionRole: string | null;
  readonly details: Record<string, unknown>;
  readonly createdAt: string;
}

export interface AnswerClaimRecord {
  readonly id: string;
  readonly projectId: string;
  readonly observationId: string;
  readonly ordinal: number;
  readonly currentRevisionId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly voidedAt: string | null;
  readonly voidReason: string | null;
  readonly currentRevision: AnswerClaimRevisionRecord | null;
  readonly revisions: readonly AnswerClaimRevisionRecord[];
  readonly propositionLinks: readonly ClaimPropositionLinkRecord[];
  readonly citationLinks: readonly ClaimCitationLinkRecord[];
  readonly assessments: readonly AnswerClaimAssessmentRecord[];
}

/**
 * Everything one observation's claim-level workspace needs: the untouched captured answer, the
 * statements drawn from it, the propositions and citations available to link, and the project's
 * current claim revisions. The operator should never have to leave this view to finish a review.
 */
export interface AnswerClaimWorkspace {
  readonly observationId: string;
  readonly runId: string;
  readonly runStatus: string;
  readonly queryTextSnapshot: string;
  readonly answerText: string | null;
  readonly citationCapture: string;
  readonly voidedAt: string | null;
  readonly claims: readonly AnswerClaimRecord[];
  readonly citations: readonly {
    readonly id: string;
    readonly position: number;
    readonly url: string;
    readonly title: string | null;
    readonly targetOwned: boolean;
    readonly voided: boolean;
  }[];
  readonly propositions: readonly {
    readonly id: string;
    readonly claimId: string;
    readonly claimCreatedAt: string;
    readonly ordinal: number;
    readonly text: string;
  }[];
}

function mapRevision(row: Row): AnswerClaimRevisionRecord {
  return {
    id: stringValue(row, 'id'),
    revision: numberValue(row, 'revision'),
    quoteText: stringValue(row, 'quote_text'),
    statementKind: stringValue(row, 'statement_kind') as AnswerStatementKind,
    offsetBasis: stringValue(row, 'offset_basis') as AnswerOffsetBasis,
    startOffset: row['start_offset'] === null ? null : numberValue(row, 'start_offset'),
    endOffset: row['end_offset'] === null ? null : numberValue(row, 'end_offset'),
    relevance: stringValue(row, 'relevance') as ClaimRelevance,
    paraphrase: nullableStringValue(row, 'paraphrase'),
    note: nullableStringValue(row, 'note'),
    supersedesRevisionId: nullableStringValue(row, 'supersedes_revision_id'),
    decompositionVersion: stringValue(row, 'decomposition_version'),
    createdBy: stringValue(row, 'created_by'),
    createdAt: stringValue(row, 'created_at'),
  };
}

function mapPropositionLink(row: Row): ClaimPropositionLinkRecord {
  return {
    id: stringValue(row, 'id'),
    claimRevisionId: stringValue(row, 'claim_revision_id'),
    propositionId: stringValue(row, 'proposition_id'),
    relation: stringValue(row, 'relation') as ClaimPropositionRelation,
    rationale: stringValue(row, 'rationale'),
    reviewer: stringValue(row, 'reviewer'),
    createdAt: stringValue(row, 'created_at'),
    supersededBy: nullableStringValue(row, 'superseded_by'),
    supersededAt: nullableStringValue(row, 'superseded_at'),
  };
}

function mapCitationLink(row: Row): ClaimCitationLinkRecord {
  return {
    id: stringValue(row, 'id'),
    claimRevisionId: stringValue(row, 'claim_revision_id'),
    citationId: stringValue(row, 'citation_id'),
    support: stringValue(row, 'support') as ClaimCitationSupportLabel,
    rationale: stringValue(row, 'rationale'),
    reviewer: stringValue(row, 'reviewer'),
    createdAt: stringValue(row, 'created_at'),
    supersededBy: nullableStringValue(row, 'superseded_by'),
    supersededAt: nullableStringValue(row, 'superseded_at'),
  };
}

function mapAssessment(row: Row): AnswerClaimAssessmentRecord {
  return {
    id: stringValue(row, 'id'),
    claimRevisionId: stringValue(row, 'claim_revision_id'),
    dimension: stringValue(row, 'dimension') as ClaimDimension,
    version: numberValue(row, 'version'),
    label: stringValue(row, 'label'),
    rationale: stringValue(row, 'rationale'),
    reviewer: stringValue(row, 'reviewer'),
    attributionSubject: nullableStringValue(row, 'attribution_subject'),
    attributionRole: nullableStringValue(row, 'attribution_role'),
    details: jsonValue<Record<string, unknown>>(row, 'details_json'),
    createdAt: stringValue(row, 'created_at'),
  };
}

function claimRow(db: DatabaseSync, projectId: string, claimId: string): Row | undefined {
  return db
    .prepare('SELECT * FROM answer_claims WHERE project_id = ? AND id = ?')
    .get(projectId, claimId);
}

/**
 * Group rows by one of their own columns, preserving the order the query produced inside each group.
 *
 * Grouping happens in JavaScript rather than through a second query per parent row, which is the
 * whole point of the batch loader below.
 */
function groupRows(rows: readonly Row[], column: string): Map<string, Row[]> {
  const grouped = new Map<string, Row[]>();
  for (const row of rows) {
    const key = stringValue(row, column);
    const bucket = grouped.get(key);
    if (bucket === undefined) {
      grouped.set(key, [row]);
    } else {
      bucket.push(row);
    }
  }
  return grouped;
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

/**
 * Assemble claim records from a set of already-loaded claim rows, using one query per child table.
 *
 * Five queries for the whole set, whatever its size. The per-claim version of this — which is what
 * `metrics-v3` shipped, under a comment claiming the opposite — issued four queries per statement, so
 * a twelve-statement answer cost 49 queries and a report over a 40-observation run cost thousands.
 *
 * Ordering is fixed in every query and preserved by the grouping, so two calls over the same data
 * return byte-identical records. The report digest depends on that.
 */
function assembleClaims(db: DatabaseSync, rows: readonly Row[]): AnswerClaimRecord[] {
  const claimIds = rows.map((row) => stringValue(row, 'id'));
  if (claimIds.length === 0) {
    return [];
  }
  const marks = placeholders(claimIds.length);
  const revisions = groupRows(
    db
      .prepare(
        `SELECT * FROM answer_claim_revisions
         WHERE claim_id IN (${marks})
         ORDER BY claim_id ASC, revision ASC`,
      )
      .all(...claimIds) as Row[],
    'claim_id',
  );
  const propositionLinks = groupRows(
    db
      .prepare(
        `SELECT link.*, revision.claim_id AS claim_id
         FROM answer_claim_propositions link
         JOIN answer_claim_revisions revision ON revision.id = link.claim_revision_id
         WHERE revision.claim_id IN (${marks})
         ORDER BY revision.claim_id ASC, link.created_at ASC, link.rowid ASC`,
      )
      .all(...claimIds) as Row[],
    'claim_id',
  );
  const citationLinks = groupRows(
    db
      .prepare(
        `SELECT link.*, revision.claim_id AS claim_id
         FROM answer_claim_citations link
         JOIN answer_claim_revisions revision ON revision.id = link.claim_revision_id
         WHERE revision.claim_id IN (${marks})
         ORDER BY revision.claim_id ASC, link.created_at ASC, link.rowid ASC`,
      )
      .all(...claimIds) as Row[],
    'claim_id',
  );
  const assessments = groupRows(
    db
      .prepare(
        `SELECT * FROM answer_claim_assessments
         WHERE claim_id IN (${marks})
         ORDER BY claim_id ASC, dimension ASC, version ASC, rowid ASC`,
      )
      .all(...claimIds) as Row[],
    'claim_id',
  );

  return rows.map((row) => {
    const claimId = stringValue(row, 'id');
    const claimRevisions = (revisions.get(claimId) ?? []).map(mapRevision);
    const currentRevisionId = nullableStringValue(row, 'current_revision_id');
    return {
      id: claimId,
      projectId: stringValue(row, 'project_id'),
      observationId: stringValue(row, 'observation_id'),
      ordinal: numberValue(row, 'ordinal'),
      currentRevisionId,
      createdAt: stringValue(row, 'created_at'),
      updatedAt: stringValue(row, 'updated_at'),
      voidedAt: nullableStringValue(row, 'voided_at'),
      voidReason: nullableStringValue(row, 'void_reason'),
      currentRevision:
        claimRevisions.find((revision) => revision.id === currentRevisionId) ??
        claimRevisions.at(-1) ??
        null,
      revisions: claimRevisions,
      propositionLinks: (propositionLinks.get(claimId) ?? []).map(mapPropositionLink),
      citationLinks: (citationLinks.get(claimId) ?? []).map(mapCitationLink),
      assessments: (assessments.get(claimId) ?? []).map(mapAssessment),
    };
  });
}

/**
 * Read the claim rows for one observation.
 *
 * Exported for report generation and for the retest comparison, both of which need exactly the
 * records the workspace shows — one definition of "what a statement contributes to a metric", shared
 * by every reader, so a report and a retest cannot drift apart.
 */
export function listAnswerClaimsForObservation(
  db: DatabaseSync,
  observationId: string,
): AnswerClaimRecord[] {
  return listAnswerClaimsForObservations(db, [observationId]).get(observationId) ?? [];
}

/**
 * Read every statement for several observations at once.
 *
 * A run report and a retest comparison both walk all the observations of a run. Doing it through the
 * single-observation entry point costs five queries per observation; this costs five for the whole
 * run, keyed by observation id so each caller still gets its own rows in ordinal order.
 */
export function listAnswerClaimsForObservations(
  db: DatabaseSync,
  observationIds: readonly string[],
): Map<string, AnswerClaimRecord[]> {
  const byObservation = new Map<string, AnswerClaimRecord[]>();
  if (observationIds.length === 0) {
    return byObservation;
  }
  for (const id of observationIds) {
    byObservation.set(id, []);
  }
  const rows = db
    .prepare(
      `SELECT * FROM answer_claims
       WHERE observation_id IN (${placeholders(observationIds.length)})
       ORDER BY observation_id ASC, ordinal ASC`,
    )
    .all(...observationIds) as Row[];
  // Assembled once for every claim in the set. Assembling per observation would put the four child
  // queries back inside a loop and leave the run cost growing with the observations, which is the
  // shape this replaced.
  for (const record of assembleClaims(db, rows)) {
    const bucket = byObservation.get(record.observationId);
    if (bucket !== undefined) {
      bucket.push(record);
    }
  }
  return byObservation;
}

/**
 * Statement counts for one observation, for the run overview page.
 *
 * Deliberately one aggregate query rather than loading the workspace: a run can hold many
 * observations, and the overview needs only to show how much of each answer was decomposed.
 */
export interface AnswerClaimSummary {
  readonly claims: number;
  readonly liveClaims: number;
  readonly assessed: number;
}

export function summarizeAnswerClaims(
  db: DatabaseSync,
  projectId: string,
  observationId: string,
): AnswerClaimSummary {
  const row = db
    .prepare(
      `SELECT
         COUNT(*) AS claims,
         SUM(CASE WHEN c.voided_at IS NULL THEN 1 ELSE 0 END) AS live_claims,
         COUNT(DISTINCT a.id) AS assessed
       FROM answer_claims c
       LEFT JOIN answer_claim_assessments a ON a.claim_id = c.id
       WHERE c.observation_id = ? AND c.project_id = ?`,
    )
    .get(observationId, projectId) as Row | undefined;
  if (row === undefined) {
    return { claims: 0, liveClaims: 0, assessed: 0 };
  }
  const count = (key: string): number => {
    const value = row[key];
    return typeof value === 'number' || typeof value === 'bigint' ? Number(value) : 0;
  };
  return { claims: count('claims'), liveClaims: count('live_claims'), assessed: count('assessed') };
}

export function getAnswerClaim(
  db: DatabaseSync,
  projectId: string,
  claimId: string,
): AnswerClaimRecord | null {
  const row = claimRow(db, projectId, claimId);
  if (row === undefined) {
    return null;
  }
  // Same assembly path as the list readers, so a single record cannot be shaped differently from the
  // set it belongs to.
  return assembleClaims(db, [row])[0] ?? null;
}

export function getAnswerClaimOrThrow(
  db: DatabaseSync,
  projectId: string,
  claimId: string,
): AnswerClaimRecord {
  const claim = getAnswerClaim(db, projectId, claimId);
  if (claim === null) {
    throw new AppError('NOT_FOUND', 'Answer claim not found.');
  }
  return claim;
}

/** The propositions available to an operator: every proposition of the project's current revisions. */
function projectPropositions(
  db: DatabaseSync,
  projectId: string,
): AnswerClaimWorkspace['propositions'] {
  return db
    .prepare(
      `SELECT p.id, p.ordinal, p.text, c.id AS claim_id, c.created_at
       FROM propositions p
       JOIN claim_revisions r ON r.id = p.claim_revision_id
       JOIN claims c ON c.id = r.claim_id
       WHERE c.project_id = ? AND c.current_revision_id = r.id
       ORDER BY c.created_at ASC, c.rowid ASC, p.ordinal ASC`,
    )
    .all(projectId)
    .map((row) => ({
      id: stringValue(row, 'id'),
      claimId: stringValue(row, 'claim_id'),
      claimCreatedAt: stringValue(row, 'created_at'),
      ordinal: numberValue(row, 'ordinal'),
      text: stringValue(row, 'text'),
    }));
}

export function getAnswerClaimWorkspace(
  db: DatabaseSync,
  projectId: string,
  observationId: string,
): AnswerClaimWorkspace {
  const row = db
    .prepare(
      `SELECT o.id, o.run_id, o.query_text_snapshot, o.answer_text, o.citation_capture,
         o.voided_at, r.status
       FROM observations o
       JOIN runs r ON r.id = o.run_id
       WHERE o.id = ? AND r.project_id = ?`,
    )
    .get(observationId, projectId);
  if (row === undefined) {
    throw new AppError('NOT_FOUND', 'Observation not found.');
  }
  const citations = db
    .prepare(
      `SELECT id, position, url, title, target_owned, voided_at
       FROM citations
       WHERE observation_id = ?
       ORDER BY position ASC`,
    )
    .all(observationId)
    .map((citationRow) => ({
      id: stringValue(citationRow, 'id'),
      position: numberValue(citationRow, 'position'),
      url: stringValue(citationRow, 'url'),
      title: nullableStringValue(citationRow, 'title'),
      targetOwned: booleanValue(citationRow, 'target_owned'),
      voided: nullableStringValue(citationRow, 'voided_at') !== null,
    }));
  return {
    observationId: stringValue(row, 'id'),
    runId: stringValue(row, 'run_id'),
    runStatus: stringValue(row, 'status'),
    queryTextSnapshot: stringValue(row, 'query_text_snapshot'),
    answerText: nullableStringValue(row, 'answer_text'),
    citationCapture: stringValue(row, 'citation_capture'),
    voidedAt: nullableStringValue(row, 'voided_at'),
    claims: listAnswerClaimsForObservation(db, observationId),
    citations,
    propositions: projectPropositions(db, projectId),
  };
}

function requireWritableRun(db: DatabaseSync, observationId: string): void {
  const row = db
    .prepare(
      `SELECT r.status, o.answer_text, o.voided_at
       FROM observations o
       JOIN runs r ON r.id = o.run_id
       WHERE o.id = ?`,
    )
    .get(observationId) as Row | undefined;
  if (row === undefined) {
    throw new AppError('NOT_FOUND', 'Observation not found.');
  }
  if (stringValue(row, 'status') !== 'OPEN') {
    throw new AppError(
      'CONFLICT',
      'The run is finalized or cancelled, so its answer cannot be re-decomposed. Generate a new report instead.',
    );
  }
  if (nullableStringValue(row, 'answer_text') === null) {
    throw new AppError('CONFLICT', 'This observation holds no captured answer text to quote.');
  }
  if (nullableStringValue(row, 'voided_at') !== null) {
    throw new AppError('CONFLICT', 'The observation was voided, so no statements may be added.');
  }
}

function nextOrdinal(db: DatabaseSync, observationId: string): number {
  const row = db
    .prepare(
      'SELECT COALESCE(MAX(ordinal), 0) AS highest FROM answer_claims WHERE observation_id = ?',
    )
    .get(observationId) as Row;
  return numberValue(row, 'highest') + 1;
}

function insertRevision(
  db: DatabaseSync,
  input: {
    id: string;
    projectId: string;
    claimId: string;
    revision: number;
    draft: AnswerClaimDraftInput;
    supersedesRevisionId: string | null;
    actor: string;
    at: string;
  },
): void {
  db.prepare(
    `INSERT INTO answer_claim_revisions
      (id, project_id, claim_id, revision, quote_text, statement_kind, offset_basis,
       start_offset, end_offset, relevance, paraphrase, note, supersedes_revision_id,
       decomposition_version, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    input.id,
    input.projectId,
    input.claimId,
    input.revision,
    input.draft.quoteText,
    input.draft.statementKind,
    input.draft.offsetBasis,
    input.draft.startOffset,
    input.draft.endOffset,
    input.draft.relevance,
    input.draft.paraphrase ?? null,
    input.draft.note ?? null,
    input.supersedesRevisionId,
    ANSWER_CLAIM_VERSIONS.decomposition,
    input.actor,
    input.at,
  );
}

export function createAnswerClaim(
  db: DatabaseSync,
  projectId: string,
  observationId: string,
  draft: AnswerClaimDraftInput,
  context: WriteContext,
): AnswerClaimRecord {
  return withTransaction(db, () => {
    requireWritableRun(db, observationId);
    const claimId = newId('acs');
    const revisionId = newId('acr');
    db.prepare(
      `INSERT INTO answer_claims
        (id, project_id, observation_id, ordinal, current_revision_id, created_at, updated_at,
         voided_at, void_reason)
       VALUES (?, ?, ?, ?, NULL, ?, ?, NULL, NULL)`,
    ).run(
      claimId,
      projectId,
      observationId,
      nextOrdinal(db, observationId),
      context.at,
      context.at,
    );
    insertRevision(db, {
      id: revisionId,
      projectId,
      claimId,
      revision: 1,
      draft,
      supersedesRevisionId: null,
      actor: context.actor,
      at: context.at,
    });
    db.prepare('UPDATE answer_claims SET current_revision_id = ? WHERE id = ?').run(
      revisionId,
      claimId,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'answer-claim.created',
      entityType: 'answer_claim',
      entityId: claimId,
      details: {
        observationId,
        revision: 1,
        relevance: draft.relevance,
        statementKind: draft.statementKind,
        offsetBasis: draft.offsetBasis,
      },
      at: context.at,
    });
    return getAnswerClaimOrThrow(db, projectId, claimId);
  });
}

/**
 * Correct a statement by appending a revision. The prior revision keeps its own links and
 * assessments, so a later reader can see what was believed before the correction.
 */
export function reviseAnswerClaim(
  db: DatabaseSync,
  projectId: string,
  claimId: string,
  draft: AnswerClaimDraftInput,
  context: WriteContext,
): AnswerClaimRecord {
  return withTransaction(db, () => {
    const claim = getAnswerClaimOrThrow(db, projectId, claimId);
    const observationId = claim.observationId;
    requireWritableRun(db, observationId);
    if (claim.voidedAt !== null) {
      throw new AppError('CONFLICT', 'This statement was voided, so it cannot be revised.');
    }
    const previous = claim.currentRevision;
    const revisionNumber = (previous?.revision ?? 0) + 1;
    const revisionId = newId('acr');
    insertRevision(db, {
      id: revisionId,
      projectId,
      claimId,
      revision: revisionNumber,
      draft,
      supersedesRevisionId: previous?.id ?? null,
      actor: context.actor,
      at: context.at,
    });
    db.prepare('UPDATE answer_claims SET current_revision_id = ?, updated_at = ? WHERE id = ?').run(
      revisionId,
      context.at,
      claimId,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'answer-claim.revised',
      entityType: 'answer_claim',
      entityId: claimId,
      details: {
        revision: revisionNumber,
        supersedesRevisionId: previous?.id ?? null,
        relevance: draft.relevance,
      },
      at: context.at,
    });
    return getAnswerClaimOrThrow(db, projectId, claimId);
  });
}

export function voidAnswerClaim(
  db: DatabaseSync,
  projectId: string,
  claimId: string,
  reason: string,
  context: WriteContext,
): AnswerClaimRecord {
  return withTransaction(db, () => {
    const claim = getAnswerClaimOrThrow(db, projectId, claimId);
    requireWritableRun(db, claim.observationId);
    if (claim.voidedAt !== null) {
      throw new AppError('CONFLICT', 'This statement has already been voided.');
    }
    db.prepare(
      'UPDATE answer_claims SET voided_at = ?, void_reason = ?, updated_at = ? WHERE id = ?',
    ).run(context.at, reason, context.at, claimId);
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'answer-claim.voided',
      entityType: 'answer_claim',
      entityId: claimId,
      details: { reason },
      at: context.at,
    });
    return getAnswerClaimOrThrow(db, projectId, claimId);
  });
}

/**
 * The relevance recorded on a statement's current revision.
 *
 * Cross-axis validation needs this before anything is written, so the form can refuse an assessment
 * that the relevance cannot support instead of storing a row the metrics later have to exclude. One
 * query, no assembly: the caller wants one column, not the whole record.
 */
export function currentClaimRelevance(
  db: DatabaseSync,
  projectId: string,
  claimId: string,
): string | null {
  const row = db
    .prepare(
      `SELECT revision.relevance
       FROM answer_claims claim
       JOIN answer_claim_revisions revision ON revision.id = claim.current_revision_id
       WHERE claim.id = ? AND claim.project_id = ?`,
    )
    .get(claimId, projectId) as Row | undefined;
  return row === undefined ? null : stringValue(row, 'relevance');
}

/** The relevance on the revision a stored proposition link belongs to, or `null` when it is absent. */
export function propositionLinkRelevance(
  db: DatabaseSync,
  projectId: string,
  linkId: string,
): string | null {
  const row = db
    .prepare(
      'SELECT claim_revision_id FROM answer_claim_propositions WHERE id = ? AND project_id = ?',
    )
    .get(linkId, projectId) as Row | undefined;
  if (row === undefined) {
    return null;
  }
  const revision = db
    .prepare('SELECT relevance FROM answer_claim_revisions WHERE id = ?')
    .get(stringValue(row, 'claim_revision_id')) as Row | undefined;
  return revision === undefined ? null : stringValue(revision, 'relevance');
}

/** The relevance on the revision a stored citation mapping belongs to, or `null` when it is absent. */
export function citationMappingRelevance(
  db: DatabaseSync,
  projectId: string,
  linkId: string,
): string | null {
  const row = db
    .prepare('SELECT claim_revision_id FROM answer_claim_citations WHERE id = ? AND project_id = ?')
    .get(linkId, projectId) as Row | undefined;
  if (row === undefined) {
    return null;
  }
  const revision = db
    .prepare('SELECT relevance FROM answer_claim_revisions WHERE id = ?')
    .get(stringValue(row, 'claim_revision_id')) as Row | undefined;
  return revision === undefined ? null : stringValue(revision, 'relevance');
}

/**
 * Re-check the claim eligibility contract on the way into storage.
 *
 * The form already refuses an inconsistent pairing. This is the second gate, for a write that did not
 * arrive through a form: a restored database, a script, or a caller that assembled the input itself.
 * A row the metric block would have to exclude is refused here instead, so what is stored and what is
 * reported cannot drift apart.
 */
/** A page that somebody identified as a recorded source was found. */
function refuseNotFoundWhenLinked(
  db: DatabaseSync,
  citationId: string,
  support: ClaimCitationLinkInput['support'],
): void {
  const linked =
    support === 'SOURCE_NOT_FOUND' &&
    db
      .prepare('SELECT 1 FROM citation_source_links WHERE citation_id = ? AND withdrawn_at IS NULL')
      .get(citationId) !== undefined;
  if (linked) {
    throw new AppError(
      'CONFLICT',
      'This citation is linked to one of your recorded sources, so the source was found. Withdraw that link on the Cited pages screen first if it is wrong.',
    );
  }
}

function requireConsistent(check: ValidationResult<unknown>, what: string): void {
  if (!check.ok) {
    throw new AppError(
      'CONFLICT',
      `${what}: ${check.issues.map((issue) => issue.message).join(' ')}`,
    );
  }
}

function currentRevisionId(db: DatabaseSync, projectId: string, claimId: string): string {
  const claim = getAnswerClaimOrThrow(db, projectId, claimId);
  if (claim.currentRevisionId === null) {
    throw new AppError('CONFLICT', 'The statement has no recorded revision to link.');
  }
  if (claim.voidedAt !== null) {
    throw new AppError('CONFLICT', 'This statement was voided, so it cannot be linked.');
  }
  return claim.currentRevisionId;
}

export function linkAnswerClaimProposition(
  db: DatabaseSync,
  projectId: string,
  claimId: string,
  input: ClaimPropositionLinkInput,
  context: WriteContext,
): AnswerClaimRecord {
  return withTransaction(db, () => {
    const claim = getAnswerClaimOrThrow(db, projectId, claimId);
    requireWritableRun(db, claim.observationId);
    const revisionId = currentRevisionId(db, projectId, claimId);
    requireConsistent(
      validateClaimPropositionLinkInput(
        {
          propositionId: input.propositionId,
          relation: input.relation,
          rationale: input.rationale,
          reviewer: input.reviewer,
        },
        claim.currentRevision?.relevance,
      ),
      'That proposition link contradicts the recorded relevance',
    );
    const existing = claim.propositionLinks.find(
      (link) => link.propositionId === input.propositionId && link.supersededBy === null,
    );
    if (existing !== undefined) {
      throw new AppError(
        'CONFLICT',
        'That statement is already linked to this proposition. Record a corrected relationship instead.',
      );
    }
    const id = newId('acp');
    db.prepare(
      `INSERT INTO answer_claim_propositions
        (id, project_id, claim_revision_id, proposition_id, relation, rationale, reviewer,
         created_at, superseded_by, superseded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
    ).run(
      id,
      projectId,
      revisionId,
      input.propositionId,
      input.relation,
      input.rationale,
      input.reviewer,
      context.at,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'answer-claim.proposition-linked',
      entityType: 'answer_claim',
      entityId: claimId,
      details: { propositionId: input.propositionId, relation: input.relation },
      at: context.at,
    });
    return getAnswerClaimOrThrow(db, projectId, claimId);
  });
}

/**
 * Record a different relationship for the same statement and proposition. The prior link is pointed
 * at the new row inside the same transaction, which is what the deferred forward reference and the
 * partial unique index require.
 */
export function supersedeAnswerClaimProposition(
  db: DatabaseSync,
  projectId: string,
  linkId: string,
  input: ClaimPropositionLinkInput,
  context: WriteContext,
): AnswerClaimRecord {
  return withTransaction(db, () => {
    const priorRow = db
      .prepare('SELECT * FROM answer_claim_propositions WHERE id = ? AND project_id = ?')
      .get(linkId, projectId);
    if (priorRow === undefined) {
      throw new AppError('NOT_FOUND', 'Statement-proposition link not found.');
    }
    const prior = mapPropositionLink(priorRow);
    if (prior.supersededBy !== null) {
      throw new AppError('CONFLICT', 'That link has already been superseded.');
    }
    const claimRow = db
      .prepare(
        `SELECT revision.claim_id FROM answer_claim_revisions revision
         WHERE revision.id = ?`,
      )
      .get(prior.claimRevisionId) as Row | undefined;
    if (claimRow === undefined) {
      throw new AppError('NOT_FOUND', 'Answer claim revision not found.');
    }
    const claimId = stringValue(claimRow, 'claim_id');
    const claim = getAnswerClaimOrThrow(db, projectId, claimId);
    requireWritableRun(db, claim.observationId);
    if (claim.currentRevisionId !== prior.claimRevisionId) {
      throw new AppError(
        'CONFLICT',
        'Only the current revision of a statement can be corrected. The statement was revised; start a new link.',
      );
    }
    requireConsistent(
      validateClaimPropositionLinkInput(
        {
          propositionId: prior.propositionId,
          relation: input.relation,
          rationale: input.rationale,
          reviewer: input.reviewer,
        },
        claim.currentRevision?.relevance,
      ),
      'That corrected relationship contradicts the recorded relevance',
    );
    const replacementId = newId('acp');
    db.prepare(
      'UPDATE answer_claim_propositions SET superseded_by = ?, superseded_at = ? WHERE id = ?',
    ).run(replacementId, context.at, linkId);
    db.prepare(
      `INSERT INTO answer_claim_propositions
        (id, project_id, claim_revision_id, proposition_id, relation, rationale, reviewer,
         created_at, superseded_by, superseded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
    ).run(
      replacementId,
      projectId,
      prior.claimRevisionId,
      prior.propositionId,
      input.relation,
      input.rationale,
      input.reviewer,
      context.at,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'answer-claim.proposition-superseded',
      entityType: 'answer_claim',
      entityId: claimId,
      details: {
        priorLinkId: linkId,
        propositionId: prior.propositionId,
        priorRelation: prior.relation,
        relation: input.relation,
      },
      at: context.at,
    });
    return getAnswerClaimOrThrow(db, projectId, claimId);
  });
}

export function linkAnswerClaimCitation(
  db: DatabaseSync,
  projectId: string,
  claimId: string,
  input: ClaimCitationLinkInput,
  context: WriteContext,
): AnswerClaimRecord {
  return withTransaction(db, () => {
    const claim = getAnswerClaimOrThrow(db, projectId, claimId);
    requireWritableRun(db, claim.observationId);
    const revisionId = currentRevisionId(db, projectId, claimId);
    const citation = db
      .prepare('SELECT observation_id, voided_at FROM citations WHERE id = ?')
      .get(input.citationId) as Row | undefined;
    if (citation === undefined) {
      throw new AppError('NOT_FOUND', 'Citation not found.');
    }
    if (stringValue(citation, 'observation_id') !== claim.observationId) {
      throw new AppError(
        'CONFLICT',
        'That citation belongs to a different answer, so it cannot support this statement.',
      );
    }
    if (nullableStringValue(citation, 'voided_at') !== null) {
      throw new AppError(
        'CONFLICT',
        'The citation was voided; record the support as metadata missing instead.',
      );
    }
    requireConsistent(
      validateClaimCitationLinkInput(
        {
          citationId: input.citationId,
          support: input.support,
          rationale: input.rationale,
          reviewer: input.reviewer,
        },
        claim.currentRevision?.relevance,
      ),
      'That support assessment contradicts the recorded relevance',
    );
    refuseNotFoundWhenLinked(db, input.citationId, input.support);
    if (
      claim.citationLinks.some(
        (link) => link.citationId === input.citationId && link.supersededBy === null,
      )
    ) {
      throw new AppError(
        'CONFLICT',
        'That statement already maps to this citation. Record a corrected support assessment instead.',
      );
    }
    db.prepare(
      `INSERT INTO answer_claim_citations
        (id, project_id, claim_revision_id, citation_id, support, rationale, reviewer,
         created_at, superseded_by, superseded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
    ).run(
      newId('acc'),
      projectId,
      revisionId,
      input.citationId,
      input.support,
      input.rationale,
      input.reviewer,
      context.at,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'answer-claim.citation-linked',
      entityType: 'answer_claim',
      entityId: claimId,
      details: { citationId: input.citationId, support: input.support },
      at: context.at,
    });
    return getAnswerClaimOrThrow(db, projectId, claimId);
  });
}

export function supersedeAnswerClaimCitation(
  db: DatabaseSync,
  projectId: string,
  linkId: string,
  input: ClaimCitationLinkInput,
  context: WriteContext,
): AnswerClaimRecord {
  return withTransaction(db, () => {
    const priorRow = db
      .prepare('SELECT * FROM answer_claim_citations WHERE id = ? AND project_id = ?')
      .get(linkId, projectId);
    if (priorRow === undefined) {
      throw new AppError('NOT_FOUND', 'Statement-citation mapping not found.');
    }
    const prior = mapCitationLink(priorRow);
    if (prior.supersededBy !== null) {
      throw new AppError('CONFLICT', 'That mapping has already been superseded.');
    }
    const claimRow = db
      .prepare('SELECT claim_id FROM answer_claim_revisions WHERE id = ?')
      .get(prior.claimRevisionId) as Row | undefined;
    if (claimRow === undefined) {
      throw new AppError('NOT_FOUND', 'Answer claim revision not found.');
    }
    const claimId = stringValue(claimRow, 'claim_id');
    const claim = getAnswerClaimOrThrow(db, projectId, claimId);
    requireWritableRun(db, claim.observationId);
    if (claim.currentRevisionId !== prior.claimRevisionId) {
      throw new AppError(
        'CONFLICT',
        'Only the current revision of a statement can be corrected. The statement was revised; start a new mapping.',
      );
    }
    requireConsistent(
      validateClaimCitationLinkInput(
        {
          citationId: prior.citationId,
          support: input.support,
          rationale: input.rationale,
          reviewer: input.reviewer,
        },
        claim.currentRevision?.relevance,
      ),
      'That corrected support assessment contradicts the recorded relevance',
    );
    refuseNotFoundWhenLinked(db, prior.citationId, input.support);
    const replacementId = newId('acc');
    db.prepare(
      'UPDATE answer_claim_citations SET superseded_by = ?, superseded_at = ? WHERE id = ?',
    ).run(replacementId, context.at, linkId);
    db.prepare(
      `INSERT INTO answer_claim_citations
        (id, project_id, claim_revision_id, citation_id, support, rationale, reviewer,
         created_at, superseded_by, superseded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
    ).run(
      replacementId,
      projectId,
      prior.claimRevisionId,
      prior.citationId,
      input.support,
      input.rationale,
      input.reviewer,
      context.at,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'answer-claim.citation-superseded',
      entityType: 'answer_claim',
      entityId: claimId,
      details: {
        priorLinkId: linkId,
        citationId: prior.citationId,
        priorSupport: prior.support,
        support: input.support,
      },
      at: context.at,
    });
    return getAnswerClaimOrThrow(db, projectId, claimId);
  });
}

/**
 * Append a fidelity or attribution assessment for the current revision. Citation support is not
 * recorded here: it belongs to a claim-to-citation mapping, because one statement can be supported
 * by one citation and contradicted by another.
 */
export function recordAnswerClaimAssessment(
  db: DatabaseSync,
  projectId: string,
  claimId: string,
  input: AnswerClaimAssessmentInput,
  context: WriteContext,
): AnswerClaimRecord {
  return withTransaction(db, () => {
    const claim = getAnswerClaimOrThrow(db, projectId, claimId);
    requireWritableRun(db, claim.observationId);
    const revisionId = currentRevisionId(db, projectId, claimId);
    const highest = claim.assessments
      .filter((assessment) => assessment.dimension === input.dimension)
      .reduce((max, assessment) => Math.max(max, assessment.version), 0);
    requireConsistent(
      validateAnswerClaimAssessmentInput(
        {
          dimension: input.dimension,
          label: input.label,
          rationale: input.rationale,
          reviewer: input.reviewer,
          attributionSubject: input.attributionSubject,
          attributionRole: input.attributionRole,
        },
        claim.currentRevision?.relevance,
      ),
      'That assessment contradicts the recorded relevance',
    );
    // Numbering continues per (revision, dimension), so a second opinion on the same revision is a
    // new version rather than a replacement of the earlier judgement.
    db.prepare(
      `INSERT INTO answer_claim_assessments
        (id, project_id, claim_id, claim_revision_id, dimension, version, label, rationale,
         reviewer, attribution_subject, attribution_role, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`,
    ).run(
      newId('aca'),
      projectId,
      claimId,
      revisionId,
      input.dimension,
      highest + 1,
      input.label,
      input.rationale,
      input.reviewer,
      input.attributionSubject ?? null,
      input.attributionRole ?? null,
      context.at,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'answer-claim.assessed',
      entityType: 'answer_claim',
      entityId: claimId,
      details: { dimension: input.dimension, label: input.label, version: highest + 1 },
      at: context.at,
    });
    return getAnswerClaimOrThrow(db, projectId, claimId);
  });
}

/**
 * Latest label per dimension for the current revision, which is what reporting reads.
 *
 * Labels are re-validated against their dimension on the way out. A stored row is normally correct
 * because the schema enforces the pairing, but a hand-edited or restored database should yield an
 * unknown label rather than a value the metrics code would then trust.
 */
export interface CurrentClaimLabels {
  readonly FIDELITY?: ClaimFidelityLabel;
  readonly ATTRIBUTION?: ClaimAttributionLabel;
}

export function currentClaimLabels(claim: AnswerClaimRecord): CurrentClaimLabels {
  const latest = new Map<ClaimDimension, { version: number; label: string }>();
  for (const assessment of claim.assessments) {
    if (assessment.claimRevisionId !== claim.currentRevisionId) {
      continue;
    }
    const current = latest.get(assessment.dimension);
    if (current === undefined || assessment.version > current.version) {
      latest.set(assessment.dimension, {
        version: assessment.version,
        label: assessment.label,
      });
    }
  }
  const result: { FIDELITY?: ClaimFidelityLabel; ATTRIBUTION?: ClaimAttributionLabel } = {};
  const fidelity = latest.get('FIDELITY');
  if (fidelity !== undefined && isClaimFidelityLabel(fidelity.label)) {
    result.FIDELITY = fidelity.label;
  }
  const attribution = latest.get('ATTRIBUTION');
  if (attribution !== undefined && isClaimAttributionLabel(attribution.label)) {
    result.ATTRIBUTION = attribution.label;
  }
  return result;
}

export function claimFidelityLabel(claim: AnswerClaimRecord): ClaimFidelityLabel | undefined {
  return currentClaimLabels(claim).FIDELITY;
}

export function claimAttributionLabel(claim: AnswerClaimRecord): ClaimAttributionLabel | undefined {
  return currentClaimLabels(claim).ATTRIBUTION;
}

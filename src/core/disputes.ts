/**
 * Challenges to a recorded result, and how one moves from receipt to outcome.
 *
 * A dispute never edits what it challenges. It is a review event beside the record, because
 * CLAIM_AND_ATTRIBUTION_TRUST §9 asks that the prior state be kept and that the latest complaint not be
 * believed merely for being the latest.
 */

export const DISPUTE_SUBJECT_TYPES = [
  'CLAIM',
  'ACHIEVEMENT',
  'SOURCE',
  'RUN',
  'FINDING',
  'REPORT',
] as const;
export type DisputeSubjectType = (typeof DISPUTE_SUBJECT_TYPES)[number];

export const DISPUTE_SUBJECT_LABELS: Record<DisputeSubjectType, string> = {
  CLAIM: 'Claim',
  ACHIEVEMENT: 'Achievement record',
  SOURCE: 'Source',
  RUN: 'Evaluation run',
  FINDING: 'Finding',
  REPORT: 'Report',
};

/** Who raised it, as a category. Names and contact details are deliberately not asked for. */
export const DISPUTE_ORIGINS = [
  'OPERATOR',
  'SUBJECT_OF_RECORD',
  'CONTRIBUTOR',
  'SOURCE_OWNER',
  'OTHER_PERSON',
] as const;
export type DisputeOrigin = (typeof DISPUTE_ORIGINS)[number];

export const DISPUTE_ORIGIN_LABELS: Record<DisputeOrigin, string> = {
  OPERATOR: 'The operator of this copy of Aporia',
  SUBJECT_OF_RECORD: 'The person or organisation the record is about',
  CONTRIBUTOR: 'Someone who says they contributed to the work',
  SOURCE_OWNER: 'The author or publisher of a source',
  OTHER_PERSON: 'Someone else',
};

export const DISPUTE_STATUSES = [
  'OPEN',
  'UNDER_REVIEW',
  'UPHELD',
  'PARTLY_UPHELD',
  'NOT_UPHELD',
  'WITHDRAWN',
] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  OPEN: 'Received',
  UNDER_REVIEW: 'Under review',
  UPHELD: 'Upheld',
  PARTLY_UPHELD: 'Partly upheld',
  NOT_UPHELD: 'Not upheld',
  WITHDRAWN: 'Withdrawn',
};

export const DISPUTE_STATUS_DESCRIPTIONS: Record<DisputeStatus, string> = {
  OPEN: 'The challenge is recorded. Nobody has examined it yet.',
  UNDER_REVIEW: 'A reviewer is examining the challenge and its evidence.',
  UPHELD: 'The reviewer agreed with the challenge. Correct the record separately.',
  PARTLY_UPHELD: 'The reviewer agreed with part of the challenge. The rationale says which part.',
  NOT_UPHELD: 'The reviewer did not agree. This does not prove the record is right.',
  WITHDRAWN: 'The challenge was withdrawn before a decision.',
};

/** A decision cannot be reached without a review, and any closed dispute can be appealed. */
export const DISPUTE_TRANSITIONS: Record<DisputeStatus, readonly DisputeStatus[]> = {
  OPEN: ['UNDER_REVIEW', 'WITHDRAWN'],
  UNDER_REVIEW: ['UPHELD', 'PARTLY_UPHELD', 'NOT_UPHELD', 'WITHDRAWN'],
  UPHELD: ['UNDER_REVIEW'],
  PARTLY_UPHELD: ['UNDER_REVIEW'],
  NOT_UPHELD: ['UNDER_REVIEW'],
  WITHDRAWN: ['UNDER_REVIEW'],
};

export function canTransitionDispute(from: DisputeStatus, to: DisputeStatus): boolean {
  return DISPUTE_TRANSITIONS[from].includes(to);
}

/** Whether the challenge is still unresolved, so the record it names should carry a warning. */
export function isUnresolvedDispute(status: DisputeStatus): boolean {
  return status === 'OPEN' || status === 'UNDER_REVIEW';
}

/** Outcomes that judge the challenge. These need a conflict-of-interest statement; a withdrawal does not. */
export function isDisputeDecision(status: DisputeStatus): boolean {
  return status === 'UPHELD' || status === 'PARTLY_UPHELD' || status === 'NOT_UPHELD';
}

/** Looking at a recorded source again, and which sources are due for it. */

export const SOURCE_CHECK_OUTCOMES = [
  'UNCHANGED',
  'CHANGED',
  'MOVED',
  'UNAVAILABLE',
  'INCONCLUSIVE',
] as const;
export type SourceCheckOutcome = (typeof SOURCE_CHECK_OUTCOMES)[number];

export const SOURCE_CHECK_OUTCOME_LABELS: Record<SourceCheckOutcome, string> = {
  UNCHANGED: 'Still says the same',
  CHANGED: 'Says something different now',
  MOVED: 'Moved to another address',
  UNAVAILABLE: 'Could not be opened',
  INCONCLUSIVE: 'Could not tell',
};

/** Days after which a source is worth another look. Choices for a reader, not a rule about truth. */
export const REVIEW_INTERVALS = [30, 90, 180, 365] as const;
export const DEFAULT_REVIEW_INTERVAL = 180;

export function parseReviewInterval(raw: string | null): number {
  const days = Number(raw);
  return REVIEW_INTERVALS.find((entry) => entry === days) ?? DEFAULT_REVIEW_INTERVAL;
}

export interface SourceStanding {
  /** When somebody last looked at it: the latest check, or else the first retrieval. */
  readonly lastSeenAt: string;
  readonly daysSinceSeen: number;
  /** Longer ago than the chosen interval. */
  readonly due: boolean;
  /** The latest check found something the evidence may no longer rest on. */
  readonly needsAttention: boolean;
}

export function needsAttention(outcome: SourceCheckOutcome | null): boolean {
  return outcome === 'CHANGED' || outcome === 'MOVED' || outcome === 'UNAVAILABLE';
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function sourceStanding(input: {
  readonly retrievedAt: string;
  readonly latestCheck: {
    readonly checkedAt: string;
    readonly outcome: SourceCheckOutcome;
  } | null;
  readonly now: string;
  readonly intervalDays: number;
}): SourceStanding {
  const { latestCheck } = input;
  const lastSeenAt =
    latestCheck !== null && Date.parse(latestCheck.checkedAt) > Date.parse(input.retrievedAt)
      ? latestCheck.checkedAt
      : input.retrievedAt;
  const daysSinceSeen = Math.max(
    0,
    Math.floor((Date.parse(input.now) - Date.parse(lastSeenAt)) / DAY_MS),
  );
  return {
    lastSeenAt,
    daysSinceSeen,
    due: daysSinceSeen >= input.intervalDays,
    needsAttention: needsAttention(latestCheck?.outcome ?? null),
  };
}

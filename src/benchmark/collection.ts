/**
 * What still has to be collected before a corpus is as large as somebody decided it should be (v0.9).
 *
 * It counts; it never writes a case, a label or a reviewer. The target is the operator's: this file does not know how
 * many cases are enough, and says what a given number can and cannot show instead.
 */
import { disagreementReport } from './review.ts';
import { compareStrings } from './provenance.ts';
import { BENCHMARK_STRATA, type BenchmarkCase, type BenchmarkStratum } from './types.ts';

export const COLLECTION_PLAN_VERSION = 'benchmark-collection-plan-v1';

export interface Interval {
  readonly low: number;
  readonly high: number;
}

/** Wilson's 95% interval for a share. Unlike the simple formula it stays inside 0–1 and works for small samples. */
export function wilsonInterval(successes: number, total: number): Interval | null {
  if (total === 0) {
    return null;
  }
  const z = 1.959963984540054;
  const share = successes / total;
  const scale = 1 + (z * z) / total;
  const centre = (share + (z * z) / (2 * total)) / scale;
  const margin =
    (z / scale) * Math.sqrt((share * (1 - share)) / total + (z * z) / (4 * total * total));
  // The ends are exact when every case, or none, succeeded; rounding must not leave them just off.
  return {
    low: successes === 0 ? 0 : centre - margin,
    high: successes === total ? 1 : centre + margin,
  };
}

export interface StratumPlan {
  readonly stratum: BenchmarkStratum;
  /** Cases that count: storage is authorised and every item is settled. */
  readonly ready: number;
  /** Cases that exist but still need work before they count. */
  readonly inProgress: number;
  /** New cases to collect once everything in progress is finished. */
  readonly toCollect: number;
}

export interface CaseWork {
  readonly caseId: string;
  readonly stratum: BenchmarkStratum;
  /** Items × reviewers still missing to give each item two reviewers. */
  readonly reviewsNeeded: number;
  readonly decisionsNeeded: number;
  readonly authorisationNeeded: boolean;
}

export interface CollectionPlan {
  readonly version: string;
  readonly targetPerStratum: number;
  readonly strata: readonly StratumPlan[];
  readonly work: readonly CaseWork[];
  readonly totals: {
    readonly ready: number;
    readonly inProgress: number;
    readonly toCollect: number;
    readonly reviewsNeeded: number;
    readonly decisionsNeeded: number;
  };
  /**
   * What a stratum of the target size could show at best: if every case came out right, the true share could still be
   * as low as `allCorrectLow`; if half did, it could be anywhere in `halfCorrect`.
   */
  readonly precision: { readonly allCorrectLow: number; readonly halfCorrect: Interval };
}

export function planCollection(
  cases: readonly BenchmarkCase[],
  targetPerStratum: number,
): CollectionPlan {
  if (!Number.isSafeInteger(targetPerStratum) || targetPerStratum < 1) {
    throw new RangeError('The target must be a whole number of at least 1.');
  }
  const work: CaseWork[] = [];
  const ready = new Map<BenchmarkStratum, number>();
  const inProgress = new Map<BenchmarkStratum, number>();
  for (const benchmarkCase of cases) {
    const report = disagreementReport(benchmarkCase);
    const count = (status: string): number =>
      report.subjects.filter((subject) => subject.status === status).length;
    const entry: CaseWork = {
      caseId: benchmarkCase.id,
      stratum: benchmarkCase.stratum,
      reviewsNeeded: count('UNANNOTATED') * 2 + count('SINGLE_REVIEWER'),
      decisionsNeeded: count('UNRESOLVED'),
      authorisationNeeded: benchmarkCase.provenance.authorizedForStorage !== true,
    };
    const finished =
      entry.reviewsNeeded === 0 && entry.decisionsNeeded === 0 && !entry.authorisationNeeded;
    const target = finished ? ready : inProgress;
    target.set(benchmarkCase.stratum, (target.get(benchmarkCase.stratum) ?? 0) + 1);
    if (!finished) {
      work.push(entry);
    }
  }
  const strata = BENCHMARK_STRATA.map((stratum): StratumPlan => {
    const readyCount = ready.get(stratum) ?? 0;
    const started = inProgress.get(stratum) ?? 0;
    return {
      stratum,
      ready: readyCount,
      inProgress: started,
      toCollect: Math.max(0, targetPerStratum - readyCount - started),
    };
  });
  const sum = (values: readonly number[]): number =>
    values.reduce((total, value) => total + value, 0);
  return {
    version: COLLECTION_PLAN_VERSION,
    targetPerStratum,
    strata,
    work: work.sort((left, right) => compareStrings(left.caseId, right.caseId)),
    totals: {
      ready: sum(strata.map((entry) => entry.ready)),
      inProgress: sum(strata.map((entry) => entry.inProgress)),
      toCollect: sum(strata.map((entry) => entry.toCollect)),
      reviewsNeeded: sum(work.map((entry) => entry.reviewsNeeded)),
      decisionsNeeded: sum(work.map((entry) => entry.decisionsNeeded)),
    },
    precision: {
      allCorrectLow: wilsonInterval(targetPerStratum, targetPerStratum)?.low ?? 0,
      halfCorrect: wilsonInterval(targetPerStratum / 2, targetPerStratum) ?? { low: 0, high: 1 },
    },
  };
}

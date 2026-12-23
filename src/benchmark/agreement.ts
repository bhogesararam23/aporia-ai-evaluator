/**
 * How far reviewers agree beyond chance (v0.9).
 *
 * The harness report says how often reviewers were unanimous. That alone misleads: two people who almost always choose
 * the commonest label agree often without agreeing about anything. This is a separate artifact, so the frozen
 * `benchmark-report-v2` keeps its bytes.
 *
 * It uses only the labels reviewers recorded. An adjudicated label is one person's later decision, not agreement.
 */
import { compareStrings, subjectLabelEntries } from './provenance.ts';
import { deriveSubjects } from './review.ts';
import { BENCHMARK_DIMENSIONS, type BenchmarkCase, type BenchmarkDimension } from './types.ts';

export const REVIEWER_AGREEMENT_VERSION = 'reviewer-agreement-v1';

/** One reviewed item: the label each reviewer gave it, one per reviewer. */
export type RatedItem = readonly string[];

export interface NominalAgreement {
  /** Items at least two reviewers labelled. Others say nothing about agreement. */
  readonly items: number;
  readonly labels: number;
  /** The share of reviewer pairs, item by item, that chose the same label. */
  readonly pairAgreement: number | null;
  /** Krippendorff's alpha for categories: 1 is perfect, 0 is what chance gives, below 0 is worse than chance. */
  readonly alpha: number | null;
  readonly alphaWithheld: 'NO_SHARED_ITEMS' | 'ONLY_ONE_LABEL_USED' | null;
}

/** Krippendorff's alpha, nominal metric. Handles any number of reviewers and items some of them skipped. */
export function nominalAgreement(ratings: readonly RatedItem[]): NominalAgreement {
  const shared = ratings.filter((item) => item.length >= 2);
  if (shared.length === 0) {
    return {
      items: 0,
      labels: 0,
      pairAgreement: null,
      alpha: null,
      alphaWithheld: 'NO_SHARED_ITEMS',
    };
  }
  const totals = new Map<string, number>();
  let observed = 0;
  let agreement = 0;
  let labels = 0;
  for (const item of shared) {
    const counts = new Map<string, number>();
    for (const label of item) {
      counts.set(label, (counts.get(label) ?? 0) + 1);
      totals.set(label, (totals.get(label) ?? 0) + 1);
    }
    const size = item.length;
    labels += size;
    let same = 0;
    for (const count of counts.values()) {
      same += count * (count - 1);
    }
    agreement += same / (size * (size - 1));
    observed += (size * (size - 1) - same) / (size - 1);
  }
  let expected = labels * labels;
  for (const total of totals.values()) {
    expected -= total * total;
  }
  const pairAgreement = agreement / shared.length;
  if (expected === 0) {
    // Nobody used a second label, so there was no way to disagree and nothing to correct for.
    return {
      items: shared.length,
      labels,
      pairAgreement,
      alpha: null,
      alphaWithheld: 'ONLY_ONE_LABEL_USED',
    };
  }
  return {
    items: shared.length,
    labels,
    pairAgreement,
    alpha: 1 - ((labels - 1) * observed) / expected,
    alphaWithheld: null,
  };
}

export interface LabelConfusion {
  readonly left: string;
  readonly right: string;
  readonly count: number;
}

export interface DimensionAgreement extends NominalAgreement {
  readonly dimension: BenchmarkDimension;
  /** Items in the corpus for this dimension, labelled or not. */
  readonly subjects: number;
  readonly unlabelled: number;
  readonly oneReviewer: number;
  /** Items left out because one reviewer recorded two different labels for them. */
  readonly selfContradicting: number;
  /** Which two labels reviewers chose for the same item, most frequent first. */
  readonly confusions: readonly LabelConfusion[];
}

export interface ReviewerAgreementReport {
  readonly version: string;
  readonly caseCount: number;
  readonly reviewers: readonly string[];
  readonly dimensions: readonly DimensionAgreement[];
  readonly notes: readonly string[];
}

export function reviewerAgreement(cases: readonly BenchmarkCase[]): ReviewerAgreementReport {
  const reviewers = new Set<string>();
  const dimensions = BENCHMARK_DIMENSIONS.map((dimension): DimensionAgreement => {
    let subjects = 0;
    let unlabelled = 0;
    let oneReviewer = 0;
    let selfContradicting = 0;
    const ratings: RatedItem[] = [];
    const confusions = new Map<string, LabelConfusion>();
    for (const benchmarkCase of cases) {
      for (const subject of deriveSubjects(benchmarkCase.input)) {
        if (subject.dimension !== dimension) {
          continue;
        }
        subjects += 1;
        const byReviewer = new Map<string, Set<string>>();
        for (const entry of subjectLabelEntries(benchmarkCase, dimension, subject.subjectId)) {
          reviewers.add(entry.reviewerKey);
          const labels = byReviewer.get(entry.reviewerKey) ?? new Set<string>();
          labels.add(entry.label);
          byReviewer.set(entry.reviewerKey, labels);
        }
        if ([...byReviewer.values()].some((labels) => labels.size > 1)) {
          selfContradicting += 1;
          continue;
        }
        const item = [...byReviewer.values()].flatMap((labels) => [...labels]).sort(compareStrings);
        if (item.length === 0) {
          unlabelled += 1;
        } else if (item.length === 1) {
          oneReviewer += 1;
        } else {
          ratings.push(item);
          countConfusions(item, confusions);
        }
      }
    }
    return {
      dimension,
      subjects,
      unlabelled,
      oneReviewer,
      selfContradicting,
      ...nominalAgreement(ratings),
      confusions: [...confusions.values()].sort(
        (left, right) =>
          right.count - left.count ||
          compareStrings(left.left, right.left) ||
          compareStrings(left.right, right.right),
      ),
    };
  });
  return {
    version: REVIEWER_AGREEMENT_VERSION,
    caseCount: cases.length,
    reviewers: [...reviewers].sort(compareStrings),
    dimensions,
    notes: [
      'Agreement is not accuracy: reviewers can share a mistake.',
      'Reviewer names were typed in. They do not prove that different people reviewed.',
      'Alpha moves a lot with few items. Read it with the number of items beside it.',
    ],
  };
}

function countConfusions(item: RatedItem, into: Map<string, LabelConfusion>): void {
  item.forEach((left, index) => {
    for (const right of item.slice(index + 1)) {
      if (left !== right) {
        const key = `${left}\n${right}`;
        into.set(key, { left, right, count: (into.get(key)?.count ?? 0) + 1 });
      }
    }
  });
}

/**
 * Runs that may be read side by side, in the order they were captured.
 *
 * This groups by the one comparability rule (`runComparison.ts`) and computes nothing new. It deliberately offers no
 * slope, average or significance: the samples are small, chosen by hand, and answers to one question vary by themselves.
 */
import { comparabilityReasons, type ComparableConfiguration } from './runComparison.ts';

export interface SeriesRun extends ComparableConfiguration {
  readonly id: string;
  readonly captureFrom: string;
}

export interface RunSeries<T extends SeriesRun> {
  /** What every run in the series shares. */
  readonly configuration: ComparableConfiguration;
  /** Earliest capture first. */
  readonly runs: readonly T[];
}

/**
 * Put every run into exactly one series. The rule compares recorded fields for equality, so belonging with one run of
 * a series means belonging with all of them. The series with the most recent capture comes first.
 */
export function groupComparableRuns<T extends SeriesRun>(runs: readonly T[]): RunSeries<T>[] {
  const ordered = [...runs].sort(
    (left, right) =>
      compareText(left.captureFrom, right.captureFrom) || compareText(left.id, right.id),
  );
  const series: { configuration: ComparableConfiguration; runs: T[] }[] = [];
  for (const run of ordered) {
    const match = series.find(
      (entry) => comparabilityReasons({ prior: entry.configuration, current: run }).length === 0,
    );
    if (match === undefined) {
      series.push({ configuration: run, runs: [run] });
    } else {
      match.runs.push(run);
    }
  }
  return series.sort((left, right) =>
    compareText(right.runs.at(-1)?.captureFrom ?? '', left.runs.at(-1)?.captureFrom ?? ''),
  );
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export type RepeatPattern =
  /** Fewer than two runs answered it, so there is nothing to compare. */
  | 'TOO_FEW'
  /** Every label recorded for it is the same. */
  | 'SAME'
  /** The labels differ, but not in a way that has a direction in time. */
  | 'VARIED'
  /** One label in every earlier run, another in every later run. */
  | 'SWITCHED_ONCE';

/**
 * How one question's labels ran across a series. `null` marks a run without an assessed answer and is skipped, because
 * a missing assessment is not a change. A run asked the same question twice contributes each label.
 */
export function repeatPattern(labels: readonly (readonly string[] | null)[]): RepeatPattern {
  const recorded = labels.filter((entry): entry is readonly string[] => (entry?.length ?? 0) > 0);
  if (recorded.length < 2) {
    return 'TOO_FEW';
  }
  if (new Set(recorded.flat()).size === 1) {
    return 'SAME';
  }
  if (recorded.some((entry) => new Set(entry).size > 1)) {
    return 'VARIED';
  }
  const sequence = recorded.map((entry) => entry[0] ?? '');
  const switches = sequence.filter((label, index) => index > 0 && label !== sequence[index - 1]);
  return switches.length === 1 ? 'SWITCHED_ONCE' : 'VARIED';
}

export const REPEAT_PATTERN_LABELS: Record<RepeatPattern, string> = {
  TOO_FEW: 'Too few to compare',
  SAME: 'Same every time',
  VARIED: 'Varied',
  SWITCHED_ONCE: 'Changed once',
};

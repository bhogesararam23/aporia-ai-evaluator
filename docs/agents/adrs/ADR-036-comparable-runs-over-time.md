# ADR-036: Show Comparable Runs Side by Side, Without a Trend Figure

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner (implementation delegated; review pending)
- Related: ADR-009, ADR-013, ADR-024, ADR-025

## Context and problem

Two runs could be compared through a finding or a report, but nobody could see five of them together. Runs were also
hard to keep comparable: every recorded condition must match, a run cannot be edited, and the operator had to retype the
conditions each time.

## Decision

1. **Runs are grouped by the existing rule, `comparison-rule-v2`, and nothing else.** No second definition of
   "comparable" exists. A run that stands alone says which condition differs.
2. **Every figure is shown with its counts. No slope, average, arrow or significance is computed.** Samples are small and
   chosen by hand, and one question's answers vary by themselves. The page says that a difference shows no cause.
3. **Missing stays missing.** A run without an assessed answer is skipped, never counted as a change.
4. **For each question the page says only whether its label repeated, varied or changed once.**
5. **A run can be repeated with its conditions filled in**, and an open run says at once whether it is comparable. The
   form asks the operator to record a real difference rather than hide it to keep the comparison.
6. **A capture file has a blank row per unanswered question.** The importer refuses blanks, so none can become an
   observation.
7. **Possible duplicate sources are pointed out, not merged.** Two records sharing an address or a long excerpt are named
   where both support one proposition. The evidence rule and its default are unchanged; ADR-025 stays open.

## Alternatives considered

- **A line chart.** Rejected for now: with two to eight hand-chosen samples, a line invites the reading that point 2
  avoids.
- **Compare across providers.** Rejected: that is the comparison the rule exists to refuse.

## Consequences and trade-offs

The page shows the latest eight runs of a series and says when it leaves others out. The duplicate notice misses copies
that were reworded and can name two pages that share a quotation for good reasons.

## Security, privacy, safety and evaluator-validity implications

No figure, verdict or stored record changes. The capture file contains question text only.

## Implementation, migration and validation

`src/core/runSeries.ts`, `src/core/duplicateSources.ts`, `src/app/routes/trends.ts`, `src/app/views/runComparability.ts`,
`src/app/captureTemplate.ts`; no migration. Tests: `tests/unit/run-series.test.ts`,
`tests/unit/duplicate-sources.test.ts`, `tests/integration/trend-workflows.test.ts`, `run-repeat-workflows.test.ts`,
`source-review-workflows.test.ts`.

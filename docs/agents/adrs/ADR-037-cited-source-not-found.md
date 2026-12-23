# ADR-037: A Cited Source That Nobody Can Find Counts Against Citation Support (`metrics-v5`)

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner, who delegated the decision
- Related: ADR-005, ADR-019, ADR-023, ADR-029, ADR-031

## Context and problem

AI answers sometimes cite pages, papers or books that do not exist. No statement-level label said so. The closest,
`METADATA_MISSING`, leaves the denominator, so an answer that invented its citations scored the same as one that cited
nothing.

## Decision

1. **A new label, `SOURCE_NOT_FOUND`, says that a reviewer looked for the cited source and found no sign of it.**
2. **It counts in the statement citation-support rate as a citation that supports nothing**, and its number is shown
   separately. This is `metrics-v5`; nothing else in the metrics changes.
3. **The reviewer has to say where they looked.** The form, the validation and the database all refuse the label
   without it.
4. **"Not found" is never written as "does not exist".** The methodology already draws that line.
5. **A page that is blocked, moved, behind a login or unreadable is not "not found".** It stays `NOT_ASSESSABLE` or
   `METADATA_MISSING` and leaves the denominator, as rule 3 of `AGENTS.md` requires.
6. **A citation linked to a recorded source cannot carry the label**, because somebody found it.
7. **A whole-answer assessment uses its existing label**, "Not supported by cited material", with the search described
   in the rationale. Benchmark cases use the new label (ADR-038).

## Alternatives considered

- **Leave it outside the denominator and only count it.** Rejected: the rate would keep rewarding invented citations.
- **A separate fabrication rate.** Rejected: it would need a denominator of citations somebody searched for, which is
  effort, not answer quality. The count is shown instead.
- **Decide it automatically from a failed address.** Rejected: Aporia fetches nothing, and a dead link is not a missing
  source.

## Consequences and trade-offs

A reviewer who searches badly will lower a rate unfairly; the recorded search lets another person check. Rates under
`metrics-v4` and `metrics-v5` differ only where the new label is used. Stored reports keep their version and figures.

## Implementation, migration and validation

Migration 016 rebuilds `answer_claim_citations`, because SQLite cannot widen a `CHECK`. A test upgrades a populated
database and compares every row, index and trigger. Code: `src/core/answerClaims.ts`, `claimEligibility.ts`,
`claimMetrics.ts`. Tests: `tests/integration/citation-not-found.test.ts`, `tests/unit/claim-metrics.test.ts`,
`tests/unit/report-compatibility.test.ts`.

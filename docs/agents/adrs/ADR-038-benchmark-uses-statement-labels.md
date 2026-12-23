# ADR-038: Benchmark Cases Use the Labels the Rubric Teaches

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner, who delegated the decision
- Related: ADR-018, ADR-020, ADR-026, ADR-029, ADR-037

## Context and problem

The annotation rubric tells reviewers to label single statements with the statement-level labels, such as
`DOES_NOT_SUPPORT` and `WRONG_ROLE`. The validator accepted only the older whole-answer labels. A reviewer who followed
the rubric would have had seven of eight citation labels, four fidelity labels and six attribution labels refused. The
fixtures used only labels that both lists share, so no test noticed. Two required strata, conditional citation support
and false sole credit, had no label that says what they are.

## Decision

1. **Fidelity, citation support and attribution in a case use the application's statement-level lists**, imported from
   `src/core/answerClaims.ts` rather than copied.
2. **`SUPPORTED`, `PARTIALLY_SUPPORTED` and `NOT_SUPPORTED` are refused for citation support**, and the message names the
   label to write instead. Accepting both spellings would show reviewers who agree as disagreeing.
3. **A test compares the rubric with the accepted labels in both directions.**
4. Contract versions stay as they are: the shape of a case does not change.

## Alternatives considered

- **Change the rubric to the short lists.** Rejected: the benchmarking plan wants wrong roles, false sole credit and
  conditional support measured separately.

## Consequences and trade-offs

A case written with the three old citation labels no longer validates. The project has never had a real case, so nothing
known is affected. More labels mean fewer examples of each, so a corpus needs more cases before per-label figures say
anything.

## Implementation, migration and validation

`src/benchmark/validate.ts`, `src/benchmark/review.ts`, `tests/unit/benchmark-rubric-labels.test.ts`. No migration.

# ADR-034: Record a Later Look at a Source Beside the Source

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner (implementation delegated; review pending)
- Related: ADR-002, ADR-009, ADR-025

## Context and problem

A source says when it was retrieved, and it and its evidence are immutable. Pages change afterwards. Nothing recorded
that somebody had looked again, what they found, or which sources nobody had looked at for a long time. The column
`access_status` always holds "not checked" and cannot be updated.

## Decision

1. **A later look is its own append-only record**: still the same, different now, moved, could not be opened, or could
   not tell. Every outcome except the first needs an explanation; a move needs the new address.
2. **It changes no source, evidence, relationship, conclusion or figure.** The evidence says what was read on its date,
   and that stays true. The claim page says that a source has changed, and a person decides what follows.
3. **The latest look by its own date counts**, not the latest one entered.
4. **How long is too long is the reader's choice** (30, 90, 180 or 365 days, starting at 180). It is a reminder, not a
   judgement: an old source is not a wrong one.
5. **Aporia opens nothing.** The check records what a person saw.

## Alternatives considered

- **Withdraw evidence automatically when a source changes.** Rejected: that would turn "the page moved" into a verdict
  about a claim.
- **Update `access_status`.** Rejected: it would overwrite history, and one value cannot say when or by whom.
- **Show an age score.** Rejected: age says nothing about accuracy.

## Consequences and trade-offs

`access_status` remains unused; removing it needs a table rebuild that is not worth its risk. "Could not be opened" is a
failure to look, not evidence that a claim is false (AGENTS.md rule 3).

## Security, privacy, safety and evaluator-validity implications

Notes may quote a page. They are in project exports and backups, and not in reports.

## Implementation, migration and validation

`src/core/sourceReview.ts`, `src/persistence/repositories/sourceChecks.ts`, `src/app/routes/sourceReview.ts`, migration
015. Tests: `tests/unit/source-review.test.ts`, `tests/integration/repositories-source-checks.test.ts`,
`source-review-workflows.test.ts`.

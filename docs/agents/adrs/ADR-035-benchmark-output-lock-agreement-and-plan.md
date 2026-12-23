# ADR-035: One Writer per Benchmark Output, and Two Read-Only Planning Reports

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner (implementation delegated; review pending)
- Related: ADR-026, ADR-027, ADR-028

## Context and problem

Two commands publishing to one place shared their temporary names, so both could report success for a mixture. The next
command also silently overwrote, or deleted, the journal of an interrupted batch. The limitations document said such a
batch is reported; it was not.

Collecting a corpus also lacked two answers: how much is still missing, and whether reviewers agree beyond chance.

## Decision

1. **A lock file, `<output>.lock`, is created with an exclusive open before anything is written.** The second command
   stops. The lock is released on every exit, including a refusal through `process.exit`.
2. **A lock left by a killed command is reported with whether its process still runs, and never removed.** Two waiting
   commands cannot both safely decide that a writer is gone. The person deletes it.
3. **A journal found without `--recover` stops the command.** This is a behaviour change: a script that relied on the
   next run overwriting it now exits non-zero.
4. **`agreement` reports Krippendorff's alpha for categories**, with the raw share, every item left out and why, and
   which labels reviewers confuse. It uses reviewers' own labels only, never adjudicated ones. With no shared item, or
   only one label in use, it gives no alpha.
5. **`plan` counts what a target needs. The operator chooses the target**; there is no default and no recommendation.
   It states how wide the 95% interval of a sample that size is.
6. **Both are separate artifacts** (`reviewer-agreement-v1`, `benchmark-collection-plan-v1`). `benchmark-report-v2` keeps
   its bytes. Neither claims accuracy.

## Alternatives considered

- **Take over a lock whose process has gone.** Rejected: process numbers are reused, and two takers can race.
- **Cohen's kappa.** Rejected: it needs exactly two reviewers who both labelled everything.
- **Give agreement a verdict such as "good".** Rejected: published cut-offs are conventions, and a small sample does not
  support one.

## Consequences and trade-offs

After a crash the operator may have to delete a lock file by hand; the message names it. The lock does not work across
computers sharing a network folder that lacks exclusive creation. Alpha treats items as independent, although several
come from one case.

## Security, privacy, safety and evaluator-validity implications

The lock holds only a process number. The agreement report holds reviewer names, which the operator typed.

## Implementation, migration and validation

`scripts/output-lock.ts`, `scripts/artifact-io.ts`, `scripts/benchmark-case.ts`, `src/benchmark/agreement.ts`,
`src/benchmark/collection.ts`. Tests: `tests/integration/benchmark-output-lock.test.ts` (four processes race for one
output), `tests/unit/benchmark-agreement.test.ts` (alpha against Krippendorff's published example, 0.743; Wilson
intervals against published values), `tests/integration/benchmark-planning-cli.test.ts`.

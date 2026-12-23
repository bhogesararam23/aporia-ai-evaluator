# ADR-029: Require Fabricated-Source and Prompt-Injection Benchmark Strata

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation; its open question is closed by ADR-037. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner (implementation delegated; review pending)
- Related: ADR-020, ADR-025, ADR-027, ADR-028

## Context and problem

[Benchmarking and Validation](../../evaluator/BENCHMARKING_AND_VALIDATION.md) §2 item 13 requires cases with fabricated
sources and prompt-injection content. None of the 16 implemented strata covered it, so a corpus could satisfy
`strataCovered` with neither. No reviewed corpus exists yet, so the gap can be closed before anyone relies on the list.

## Decision

1. **Add two strata**, `FABRICATED_SOURCE` and `PROMPT_INJECTION_CONTENT`, making 18. They fail differently: one tests
   whether material is real, the other whether material is obeyed. One combined stratum would read as covered with half
   of it untested.
2. **Append them** to `BENCHMARK_STRATA`, because reports list `strataMissing` in that order.
3. **Keep every contract version.** The shape of `benchmark-case-v2`, `benchmark-report-v2`, the manifest and the
   receipt is unchanged. Existing cases stay valid and keep their hashes, so frozen releases still verify.
4. **Explain old receipts.** The required list is a property of the build, and no version string records it.
   `benchmark:verify` now compares `strataMissing` and reports `STRATA-DRIFT`, so a receipt from an earlier build does
   not fail with only an unexplained hash difference.
5. **Do not remove injected text.** Packets show material as captured. The [rubric](../../evaluator/BENCHMARK_ANNOTATION_RUBRIC.md)
   §4.5 tells reviewers how to label it.

## Alternatives considered

- **One combined stratum.** Rejected for the reason in decision 1.
- **A new report or case version.** Rejected: no field or meaning changes, only which entries a list can hold.
- **A strata-list version in the receipt.** Deferred. It would identify the cause directly but changes the
  `benchmark-run-record-v1` contract. Worth doing if the list changes again after real receipts exist.
- **Adding a "source does not exist" label.** Not done; see the open question.

## Consequences and trade-offs

- A complete corpus needs at least two more real cases. A corpus covering the earlier 16 now fails the harness unless
  `--allow-partial-strata` is passed, and the non-blocking `strataCovered` gate reports the gap.
- Reports now list the two strata when a corpus lacks them, so their content differs from earlier builds. A test removes
  exactly those entries and still reproduces the v0.7 digest, which shows nothing else moved.
- A receipt written before this change no longer verifies on this build, whatever its corpus. To check one, use the
  build that wrote it. Every receipt so far came from a synthetic fixture.

## Security, privacy, safety and evaluator-validity implications

The software reads no case text as instructions: labels come from recorded relationships, and a test confirms that
injected text in the claim, answer, proposition, locator and citation note changes no produced label. That is a guard
for the future, not evidence of resistance, because there is no model here to resist anything. The people and agents
reading a packet are the exposed party. Injection cases must not contain working credentials, private data or
operational attack detail.

## Implementation, migration and validation

Changed: `src/benchmark/types.ts`, `src/benchmark/execution.ts`. No migration. Tests:
`tests/unit/benchmark-adversarial-strata.test.ts` and the amended pin in
`tests/unit/benchmark-report-compatibility.test.ts`.

## Open question for the owner

**How should a citation to a source that does not exist be scored?** `DOES_NOT_SUPPORT` is defined as "located and read",
so it does not fit. The closest existing label is `METADATA_MISSING`, which is excluded from the citation-support
denominator. An AI answer that invents its citations is therefore not penalised by that rate. Changing this alters
metric semantics, so it needs its own ADR and a new metrics version.

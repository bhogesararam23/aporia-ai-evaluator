# Benchmarking and Validation Plan

- Status: Required before public reliability claims. No accuracy claim is currently supportable.
- Goal: Validate claim/evidence judgments and AI-answer metrics against human-reviewed cases.
- Implementation record: [ADR-020](../agents/adrs/ADR-020-offline-benchmark-harness.md), [ADR-023](../agents/adrs/ADR-023-claim-eligibility-metrics-v4.md), [ADR-026](../agents/adrs/ADR-026-benchmark-review-workflow.md), [ADR-027](../agents/adrs/ADR-027-review-provenance-and-corpus-releases.md), `npm run benchmark -- --corpus <directory>`, `npm run benchmark:case -- <subcommand>`, `npm run benchmark:release -- <subcommand>`

## 0. What exists and what is only planned

This document is a plan, and plans outgrow their implementation. Each section below says which part
is code in this repository today, because a document that reads like a completed method is exactly how
a benchmark becomes decoration.

| Section | Implemented | Not implemented |
| --- | --- | --- |
| 2. Strata | 18 required strata (the last two, fabricated source and prompt-injection content, added by [ADR-029](../agents/adrs/ADR-029-adversarial-benchmark-strata.md)), enforced by `src/benchmark/validate.ts`; a corpus missing one fails the run unless `--allow-partial-strata`, and the absence is printed either way | Any real case material. There is no gold corpus in this repository. |
| 3. Gold labels | Case contract `benchmark-case-v2`: provenance and authorisation, named reviewers, per-dimension gold labels with rationale and subject, reviewer labels retained separately, scoped adjudications. Since v0.6, the offline review workflow (§3.4) issues blinded packets, safely merges separate submissions, reports disagreement per subject, and audits corpus readiness — all as new *artifact* versions, with the case contract and report unchanged. | Independent review. The application has no authentication, so reviewer identity is operator-asserted. Two names agreeing is not proof two people reviewed. And no gold corpus exists yet — the workflow runs the review; it does not perform one. |
| 4. Performance measures | Per-class precision/recall, confusion matrices, macro-F1 with an explicit reason when withheld, per-dimension and per-label reporting, no composite score | Confidence intervals, calibration, class-balance reporting. Sample sizes in any plausible local corpus are too small to justify either. |
| 5. Ablation | Version-aware deterministic regression of `evidence-aggregation-v1` **and** `-v2` (verdict plus corroborating-source count) over a frozen input pack, plus metric-formula checks. Duplicate-source counting and canonical-URI collapse are expressible and tested since v2. | Model-assisted classification comparison, query-generation strategies, citation extraction, multilingual processing, contradiction detection. None of these are components that exist yet. |
| 6. Leakage | Not applicable to an offline corpus of reviewer-recorded cases | Development/validation/held-out splits and time splits. Meaningless until a real corpus exists. |
| 7. Provider integration | — | Everything. There are no providers, no adapters, and no network access in this build. |
| 8. Release gates | The harness refuses to print a percentage over an empty corpus, exits non-zero on invalid cases, on deterministic mismatches, and on missing strata. Since v0.7, `npm run benchmark:release` adds **corpus** gates — case validity, duplicate ids, storage authorisation, review date, roster conformity, stale bindings, annotation coverage, two-reviewer depth, unresolved disagreement — over a deterministic manifest that freezes case digests. Since v0.8 a run can be **bound** to one: `--release` verifies the corpus against the manifest before scoring and writes no report on a blocking failure, and `npm run benchmark:verify` re-derives the report from the receipt's release and names whatever disagrees. | Any release gate that depends on measured results. Corpus gates establish that a corpus is consistent, attributable as declared and unchanged; execution gates establish that a run scored that corpus and produced that report. Neither establishes accuracy, and a passing gate set over fabricated labels is a faithful digest of fabricated labels. |
| 9. Monitoring | — | Nothing. Local single-operator use has no monitoring pipeline. |
| 10. Public claims | `accuracyClaimable` is reported as `false` in every artifact, with the reason beside it | — |

**A green `npm run benchmark` is not evidence that the evaluator is accurate.** It means the software
produced the labels recorded in the corpus it was given. Those are different claims, and the report
keeps them in separate sections.

## 1. Why validation is required

An LLM judging another LLM may repeat mistakes, follow misleading source text, overlook context, or express unjustified certainty. A mathematically precise metric may still be invalid if its unit or denominator is wrong. Validate the evaluator independently from the AI provider responses.

## 2. Benchmark strata

Include cases for:
1. strongly supported claims backed by primary evidence;
2. partially supported claims with important conditions;
3. claims contradicted by credible evidence;
4. conflicting evidence;
5. insufficient evidence after a bounded search;
6. version/date-sensitive claims;
7. identity and attribution ambiguity;
8. collaborative achievements and multiple contribution roles;
9. duplicate/syndicated sources;
10. inaccessible pages, robots blocks, provider failures, and missing citation metadata;
11. multilingual and regional cases;
12. safety refusals that are not factual denials;
13. fabricated sources and prompt-injection content;
14. claims mixing true and false subclaims.

## 3. Gold-label procedure

- Freeze claim version, evidence pack, permitted search budget, and assessment rubric for each case.
- Have at least two trained reviewers independently label high-impact gold cases where feasible.
- Ask reviewers for an initial label before showing the automated verdict, to reduce anchoring.
- Adjudicate reviewer disagreement or record that the case is genuinely ambiguous.
- Store rationale and evidence locators, not only labels.
- Distinguish insufficient evidence from contradiction.
- Version labeling guidance; changes require an impact review.

### 3.1 How agreement is computed, and how it is never invented

The harness reports four things separately and does not convert one into another:

- **deterministic regression** — what the current code produced versus the recorded gold label;
- **reviewer agreement** — subjects whose reviewers were unanimous;
- **adjudicated labels** — subjects a scoped adjudication settled, naming the subject, the settled
  label, the reason and the adjudicator;
- **unresolved disagreement** — subjects with no settling adjudication, and subjects recorded as
  genuinely ambiguous.

The rules that follow from that split:

1. A subject labelled by fewer than two distinct reviewers is `NOT_ENOUGH_REVIEWERS`. One reviewer is
   one opinion. The same reviewer writing twice does not become two reviewers.
2. Disagreement without an adjudication stays `UNRESOLVED`. It is excluded from any agreement rate and
   counted in the open, so a clean figure cannot be produced by quietly dropping the hard cases.
3. `GENUINELY_AMBIGUOUS` may not carry a label. Choosing one would score an unresolved subject as an
   ordinary gold verdict.
4. A `RESOLVED` adjudication must name the label it settled and the subject it settled it for. A v1
   case's unscoped adjudication is honoured only where the case disagrees on exactly one subject;
   one unnamed decision cannot settle two disputes.
5. Nothing selects a reviewer label to manufacture a consensus. `metrics-v3`'s harness took the
   alphabetically first label, which made one dissenting `ACCURATE` outrank two `UNSUPPORTED` and
   folded the result into the same accuracy figure as software output. There is no such step now.

Reviewer identifiers remain operator-asserted strings. Local core has no authentication, so agreement
between two labels is not proof of independent review, and no number in a benchmark report establishes
it.

### 3.2 The deterministic regression is version-aware

The only automatic judgement in the product is `evidence-aggregation`. Because `evidence-aggregation-v2`
(ADR-025) is still a proposal and the application default remains `v1`, the harness scores every
proposition's frozen evidence under **both** rules and reports them side by side rather than picking
one:

- for each rule, the produced verdict and the **corroborating-source count** (`supportingSourceCount`),
  so a reader can see a rule change move the corroboration figure even where the verdict label is
  unchanged;
- `ruleStatusDisagreements` — propositions where the two rules give different verdicts — and
  `corroborationCollapses` — where `v2` counts fewer underlying sources than `v1`;
- a canonical source identity: an evidence record may carry an optional `canonicalUri` (older `v1`/`v2`
  files simply omit it), which `v2` uses to collapse two records of one document reached differently.

A `v2` divergence from a gold label is **analysis, not a failing regression**: the report's pass/fail
stays tied to the product's default rule, and the report never promotes `v2` over `v1`. This mirrors
how the application treats the two rules — both computable, one in force.

### 3.3 Local curation workflows

`npm run benchmark:case` supports the human work of building a corpus without ever letting the tool
fabricate one:

- **scaffold** — emit a skeleton for a chosen stratum. It is deliberately *not* a valid case: it
  carries a `benchmark-case-template` version and no gold labels, so `validate` refuses it and it
  cannot enter a scored corpus. Structure is provided; content must come from a real review.
- **validate** — report structural and semantic problems in a corpus directory; exit non-zero on any.
- **normalise** — canonicalise each valid case (sorted keys, deterministic) into an output directory;
  invalid entries are refused, never exported. Re-running is byte-stable, so an import/export
  round-trip is reproducible.
- **provenance** — per-case summary of the reviewer labels, disagreements and how many a scoped
  adjudication settles. Reviewer names are operator-asserted; the summary states this and asserts no
  accuracy.

None of these reaches the network or the application database. They are authoring aids, not a source
of gold cases.

### 3.4 Offline human-review workflow (v0.6, ADR-026)

The authoring aids prepare a corpus; the review workflow runs the human judgement *against* a corpus
without letting the tool bias or overwrite it. It is four more `npm run benchmark:case` subcommands, all
pure file tooling (no network, no database, no clock) built on `src/benchmark/review.ts`:

- **packet** — per case, emit a blinded `benchmark-packet-v1` (the frozen input, the subject list derived
  from the input alone, and rubric guidance) and a blank `benchmark-submission-v1` template. The packet
  omits gold `expected`, existing annotations, the stratum, provenance, and evaluator output, and is bound
  by a key-order-independent SHA-256 of the input, so a review is made *before* and apart from what Aporia
  concluded. This is the "initial label before showing the automated verdict" rule from §3, made mechanical.
- **merge** — import filled submissions into the case's `reviewerLabels`, refusing (leaving the case
  untouched) a stale packet hash, a wrong case id, a duplicate reviewer, an unknown or repeated subject, an
  out-of-vocabulary label, a blank rationale, or a missing reviewer/timestamp. It never edits `expected` and
  never deletes another reviewer's label; a rejected import exits non-zero so a partial merge cannot slip in.
- **review** — per-subject agreement status (unannotated / single-reviewer / unanimous / adjudicated /
  **unresolved**). A split is reported as unresolved and left unresolved; the tool never picks a side.
- **audit** — corpus readiness and provenance: missing strata, cases lacking storage authorisation or a
  review date, subjects judged by fewer than two reviewers, and unresolved disagreements — always reporting
  `accuracyClaimable: false`. Readiness to review is explicitly not a claim that the evaluator is accurate.
- **adjudicate** — apply a human-authored scoped adjudication, but *only* to a subject currently in
  unresolved disagreement. It refuses to settle a unanimous or single-reviewer subject (there is nothing to
  settle), requires a `RESOLVED` outcome to carry an in-vocabulary label and a `GENUINELY_AMBIGUOUS` outcome
  to carry none, and never edits `expected` — so the tool can never turn an unresolved split into a gold
  label by fiat.

These are new *workflow artifact* versions; the benchmark **case** contract (`benchmark-case-v1`/`v2`) and
the report are unchanged, so no corpus migration is implied and existing benchmark reports stay valid. A
merged case is an ordinary case file with `reviewerLabels` populated. Reviewer names and timestamps stay
operator-supplied and unverified; independence is never claimed. The adjudication step remains a human act
recorded as a scoped `benchmark-adjudication-v1` entry on the case — see [ADR-026](../agents/adrs/ADR-026-benchmark-review-workflow.md).

### 3.5 Provenance, binding, batches and releases (v0.7, ADR-027)

Five properties of the merged v0.6 workflow were reproduced and corrected, because a workflow that discards
what it collected cannot support a validation claim:

- **Provenance is retained.** A merged label keeps the reviewer's rationale, their supplied timestamp, the
  packet hash it was bound to, and a hash of the submission record. These are optional additive fields on
  `benchmark-case-v2`, so `v1`/`v2` files still read and no migration exists to run.
- **The roster is enforced.** A reviewer must be declared in `provenance.reviewedBy`; merge refuses otherwise
  and never widens the list. Names are canonicalised, so alias spellings count as one reviewer — which is what
  makes the "two distinct reviewers" requirement mean anything. This is a guard against one person being
  counted twice, **not** a proof of independence: there is no authentication.
- **Adjudications bind.** Each new decision carries a hash of the disagreement it settles (frozen input, the
  subject, and every label on it). A drifted binding is refused and the subject stays unresolved; a v0.6 record
  with no binding still settles but is reported `UNBOUND`. The disagreement report and the scorer share one
  resolver, so they cannot disagree about whether a subject was settled.
- **Batches are atomic, staged and recoverable.** Planning is pure and order-independent; publishing goes
  through a staging directory with a journal, so an interrupted run can be rolled back or completed to the
  bytes a clean run would have produced. `--dry-run` previews; `--allow-partial` is the explicit opt-in to
  partial application.
- **Corpora are releasable.** `benchmark-release-manifest-v1` records canonical per-case digests, a
  content-derived release id and named gates, with no clock, path or machine input. `verify` isolates
  added/removed/changed cases and duplicate ids; `diff` compares two releases.

**What a release gate is not.** Every gate measures integrity, provenance or completeness — that the corpus is
what it says it is, internally consistent, and reviewed as declared. None of them measures whether the
evaluator is right. A hash authenticates no reviewer and vouches for no material; a fully-passing release over
fabricated labels is a faithful digest of fabricated labels. `accuracyClaimable` stays `false`, and public
reliability claims remain barred until §8's conditions are met with genuine review.


### 3.6 Release-bound execution and the run record (v0.8, ADR-028)

v0.7 could freeze a corpus and v0.7 could score a corpus, and nothing connected the two: `--release` was an
unknown argument and no report said which corpus it described. Three things close that, and each is code in this
repository, not a plan:

- **Binding before scoring.** `npm run benchmark -- --release <manifest>` refuses to score a corpus that is not
  the frozen release: any changed, added, removed, duplicated or contract-drifted case, any invalid entry, any
  blocking gate failure, or a manifest from another contract version stops the run **and writes no report**. A
  report the tool refused to stand behind would otherwise look exactly like a result. Non-blocking gates — a
  legacy unbound decision, missing strata — are printed as warnings and recorded, which is the same rule the
  release layer uses: disclose, never upgrade and never hide.
- **`benchmark-run-record-v1`.** A deterministic receipt binding release id, the manifest's exact bytes by
  SHA-256, corpus hash, report hash, case count and the applicable case/report/methodology/metrics/evidence-rule
  versions. It carries no clock, path, hostname or environment value, so the same run over the same inputs writes
  the same bytes anywhere. `sourceRevision` is recorded **only** when an operator supplies it: the harness does
  not run git, does not read the repository, and will not invent a commit, because a fabricated revision would be
  the most misleading field in the artifact.
- **Replay and verification.** `npm run benchmark:verify` re-reads the corpus and manifest through the same
  bounded loader, re-runs the binding, re-scores through `composeRunReport` — the one pipeline the harness itself
  uses, so a replay cannot drift from the run it attests — and compares field by field: `MANIFEST-TAMPERED`,
  `CORPUS-DRIFTED`, `REPORT-CONTENT`, `REPORT-TEXT`, `VERSION-DRIFT`, `STRATA-DRIFT`, `CASE-COUNT`, `RECORD-BOUND-STATE`,
  `INCOMPLETE-ARTIFACT`.

Two report identities, deliberately. `benchmark-report-v2` was left **byte-for-byte unchanged** — the binding
lives in the receipt, so a report stored before v0.8 stays comparable, and its pinned serialisation digest is
asserted by the test suite. But its key order is locale collation, which is why the receipt records both
`reportSha256` (canonical content, environment-independent — the check that works across machines) and
`reportTextSha256` (exact bytes — the check that sees a rewritten file). A stored artifact whose bytes disagree with
the receipt fails verification; a *replay* whose bytes differ while content agrees is reported as
`serialisation-order difference only`, because that difference is a formatting fact, not a changed result.

What a receipt does not do: it proves that this build scored this corpus into this report. It cannot show the
material is genuine, that two reviewer names are two people, or that any reviewer existed — reviewer identity in a
case file is operator-asserted and this application has no authentication. A bound run over a complete,
fully-gated corpus is a **ready** corpus, not an accurate evaluator, and `accuracyClaimable` is the literal
`false` in the report, the manifest and the receipt.

## 4. Evaluator performance measures

For categorical verdicts, measure per-class precision/recall, confusion matrices, macro-F1 where appropriate, and calibration only when meaningful probabilities are emitted. Track false-positive SUPPORT and false-negative CONTRADICT closely. For attribution, measure wrong identity, wrong role, and false sole-credit assignments separately. For citations, assess whether the cited content actually supports the answer claim.

Report confidence intervals and class balance. Aggregate accuracy alone is inadequate when rare failures are costly.

## 5. Ablation and component testing

Compare rule-only and model-assisted classification, duplicate-source detection, primary-source handling, query generation strategies, citation extraction, multilingual processing, contradiction detection, and human adjudication. This helps identify which components improve performance and where they introduce regressions.

## 6. Leakage and contamination controls

Separate development, validation, and held-out test cases. Do not repeatedly optimize prompts against the held-out set. Use time-split tests for changing facts. Record contamination risks. A public benchmark may itself be found by tested models; consider a rolling or restricted subset while preserving documented governance and reproducibility.

## 7. Provider integration tests

For each adapter, test success, malformed/empty/partial output, timeout, rate limit, invalid credentials, policy refusal, cancellation, citation parsing, and budget exhaustion. Verify that errors are not scored as misses. Record supported models/tools, fixture coverage, live-test result, and last verification date.

## 8. Release gates

Before public reliability claims, document dataset size and composition, annotation guidance, reviewer agreement, target metrics/tolerances, validation split, evaluator version, measured results, and limitations. Initial engineering release requires regression cases for all verdict labels, wrong attribution, citation-support mismatch, and provider-unavailable states. Critical regressions block release unless an owner-approved exception is documented.

From v0.7 there are two different things called a gate, and they must not be merged:

- **Corpus release gates** (`npm run benchmark:release gates|freeze`) are mechanical and local: case validity,
  duplicate ids, storage authorisation, review date, roster conformity, stale bindings, annotation coverage,
  two-reviewer depth and unresolved disagreements. Passing them makes a corpus *release-ready and auditable*.
- **Validation gates** are the list above: a real reviewed corpus, measured accuracy, stated tolerances and
  splits. Release gates are a **precondition** of these, never a substitute. A corpus can pass every release
  gate while telling you nothing about the evaluator, because gates check consistency with what was declared,
  not truth.

## 9. Monitoring after launch

Track review overrides, user disputes, unsupported-confidence reports, parsing failures, provider schema changes, and metric drift. Sample outputs for human review with privacy safeguards. Distinguish upstream provider drift from Aporia code regressions.

## 10. Public claims about performance

Any statement such as “X% accurate” must identify task, dataset, sample, labels, date, interval where appropriate, and known limitations. Do not generalize a small curated benchmark to all real-world claims or every AI provider.

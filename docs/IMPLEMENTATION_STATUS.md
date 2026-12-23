# Implementation Status — Local Core

- Status: Implemented and verified against the running application; owner acceptance and release remain pending
- Date: 2026-12-23
- Branch: `main` at `aa73819`
- Milestones: v0.1–v0.8 are merged to `main` (v0.3 `43ce438` via PR #5, v0.4 `638f0a3` via PR #6, evidence-corroboration fix `6fcfff3` via PR #7, v0.5 `d941171` via PR #8, v0.6 `2b1ecab` via PR #9, v0.7 `e72e77a` via PR #10, v0.8 `aa73819` via PR #11). None is owner-accepted: ADR-008 through ADR-028 are all still **Proposed**.
- Scope: local-first evidence evaluation without provider, cloud, crawler, or publishing integrations

This matrix records what is actually implemented and verified in this repository. “Validated” means the named local check ran successfully; it does not mean an external review, production deployment, or provider validation occurred. The existing documents remain the requirements source of truth.

## 1. Capability status

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| Local project workspace | Implemented / Validated | Project creation and profile editing, target entities, lifecycle and audit; `src/persistence/repositories/projects.ts`, `src/app/routes/projects.ts` | `tests/integration/repositories-projects.test.ts`, `tests/integration/project-workflows.test.ts` |
| Entity records and roles | Implemented / Validated | Entity types, aliases, URLs, declared identity status/method/scope; no independent verification | Repository and HTTP tests; identity copy is asserted |
| Claims and immutable revisions | Implemented / Validated | Append-only revisions, current revision, lifecycle; `src/core/lifecycle.ts`, `src/persistence/repositories/claims.ts` | Schema, repository, and claim workflow tests |
| Atomic propositions | Implemented / Validated | Immutable propositions, conditions, time interval, units, evidence requirements, expected criterion, ambiguity notes | Schema and claim workflow tests |
| Sources and provenance | Implemented / Validated | Source descriptor, access route, retrieval time, type, independence, notes; no remote retrieval | Schema, repository, and evidence tests |
| Evidence items and locators | Implemented / Validated | User-supplied excerpt, locator, extraction method/time, SHA-256 digest, fixed provenance | Schema and repository tests |
| Supporting/contradictory evidence | Implemented / Validated | Active relationships coexist; one active pair; supersession retains history | Core, schema, repository, claim workflow tests |
| Deterministic evidence rule | Implemented / Validated | `evidence-aggregation-v1` with explicit precedence/caveats | Core evidence tests and report tests |
| Human proposition assessment | Implemented / Validated | Append-only versions, rationale, reviewer, evidence snapshot; disagreement with rule is visible | Schema, repository, report tests |
| Versioned query sets | Implemented / Validated | Draft/approved, per-name versions, frozen approved text, clone for retest | Repository, query set HTTP workflow tests |
| Manual evaluation runs | Implemented / Validated | Frozen query-set/config snapshots, open/finalized/cancelled, immutable terminal state | Schema, repository, run workflow tests |
| Manual observation capture | Implemented / Validated | Exact prompt snapshot, raw answer, status, context, citation capture state; no provider call | Repository, claim/run HTTP tests |
| Observation JSON import | Implemented / Validated | Strict, all-or-nothing import with citations and assessments; ordinal mapping | `tests/integration/evaluation-workflows.test.ts` |
| Citations and target ownership | Implemented / Validated | Recorded URLs, titles/snippets, target-owned flag, one-way void | Schema, repository, run workflow tests |
| Answer assessments | Implemented / Validated | Presence, fidelity, citation support, attribution; versioned per dimension; role field | Core metrics and run workflow tests |
| Separate metrics v1 | Implemented / Validated | Mention, target/any citation, citation support, fidelity, attribution, observed coverage; explicit denominators/exclusions | `docs/evaluator/IMPLEMENTED_METRICS_V1.md`, core metrics tests |
| Coverage and unknowns | Implemented / Validated | Errors/refusals/timeouts excluded with reasons; null rates when no eligible units | Core and schema tests; report tests |
| Metrics v2: intent-group coverage | Implemented / Validated | Coverage aggregates repeated queries by controlled intent, exposes untested and partially assessed groups, and preserves v1 snapshots; `src/core/metrics.ts` | `tests/unit/metrics.test.ts`, snapshot tests |
| Recorded-evidence semantics | Implemented / Validated | Status and independence labels name reviewer records; no credibility score or independent-verification claim; standing rule caveat | Vocabulary/evidence tests, report tests |
| Atomic primary + audit | Implemented / Validated | Project, claim, source, query set, run, website audit and achievement creation wrap the primary rows and audit event in one transaction | `tests/integration/audit-atomicity.test.ts` |
| Migration identity | Implemented / Validated | Applied names and checksums are checked; a renamed applied migration is refused | `tests/integration/migrations.test.ts` |
| Local HTML audit | Implemented / Validated | User-supplied paste/upload, parse5, in-document findings, network checks unavailable | Website unit tests, audit repository and upload tests |
| HTML snapshot storage | Implemented / Validated | SHA-256, byte length, raw local snapshot, findings/unavailable/metadata; immutable | Audit schema and repository tests |
| Immutable report snapshots | Implemented / Validated | Versioned snapshot, rendered only from stored JSON; earlier reports retained and superseded | Reporting unit, service, repository, HTTP immutability tests |
| JSON/CSV exports | Implemented / Validated | Report JSON, metrics/findings/observations CSV, local audit JSON, project JSON; formula-injection protection; download audit events | CSV unit tests, workflow and audit tests |
| Run comparisons | Implemented / Validated | Only identical query set/config are comparable; deltas labelled descriptive, not causal | Reporting unit tests |
| Audit trail | Implemented / Validated | Append-only local events; project deletion removes them (disclosed); export actions audited | Audit/schema, project, claim, run tests |
| Deletion and export control | Implemented / Validated | Explicit JSON export and typed-name project deletion with cascade disclosure | Project workflow tests |
| Server-rendered UI | Implemented / Validated | Complete claim/evidence/query/run/audit/report workflows, empty/error states, forms | HTTP, workflow, and accessibility tests |
| Local security controls | Implemented / Validated | Loopback binding, Host/Origin/CSRF, CSP, body/upload limits, escaping, safe URLs, parameterized SQL | Config, security, body, HTTP, view, audit tests |
| Documentation and runbook | Implemented / Validated | Architecture, schema, metrics, testing, limitations, operations, README | Link check, docs tests, and manual review |
| CI quality gate | Implemented / Validated | GitHub Actions runs `npm run check` and, since v0.5, `npm run verify:workflow` on Node 24 across Linux, macOS and Windows | Hosted runs 40773185352 (`38d3006`) and 40775144790 (`4dae6ce`) succeeded; the v0.4 checkpoints recorded in the session report are cited there per push |

### v0.3 additions

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| Answer-statement decomposition | Implemented / Validated | `008_answer_claims.sql`, `src/core/answerClaims.ts`, statement workspace at `/…/observations/:observationId/claims`; raw answer never edited; corrections create superseding revisions | `tests/unit/answer-claims.test.ts`, `tests/unit/answer-claim-inputs.test.ts`, `tests/integration/schema-answer-claims.test.ts`, `tests/integration/repositories-answer-claims.test.ts`, `tests/integration/answer-claim-workflows.test.ts` |
| Quote location and verification | Implemented / Validated | Exact/normalised/no-offset bases in Unicode **code points**; NFKC mapping back to code-unit positions; a trigger re-derives the quote from the stored answer | `tests/unit/answer-claim-inputs.test.ts` (astral-character offsets, whitespace-only refusal), `tests/integration/schema-answer-claims.test.ts` |
| Statement–proposition relations | Implemented / Validated | One-to-many and many-to-one links over `SUPPORTS_TARGET`, `PARTIALLY_SUPPORTS_TARGET`, `CONTRADICTS_TARGET`, `QUALIFIES_TARGET`, `DOES_NOT_ADDRESS_TARGET`, `AMBIGUOUS_TARGET`, `REFUSES_TARGET`, `ABSTAINS_TARGET`, `OMITS_TARGET`, `NOT_ASSESSABLE_TARGET`; corrections supersede, never delete. `OMITS_TARGET` is reachable only from a statement that partially addresses the target or records an omission | `tests/integration/repositories-answer-claims.test.ts`, `tests/unit/claim-eligibility.test.ts`, `tests/integration/schema-evaluator-integrity.test.ts` |
| Statement–citation mapping | Implemented / Validated | Support label per mapping row (`SUPPORTS`, `PARTIALLY_SUPPORTS`, `SUPPORTS_WITH_CONDITIONS`, `DOES_NOT_SUPPORT`, `UNCLEAR`, `METADATA_MISSING`, `NOT_ASSESSABLE`), shared citations recorded as shared; citation presence is never treated as accuracy | `tests/unit/claim-metrics.test.ts`, `tests/integration/answer-claim-workflows.test.ts` |
| Statement-level attribution | Implemented / Validated | Right person/wrong role, partial, ambiguous, incorrect, unattributed, false sole credit, collaborative/organisational labels; authorship is never inferred from a name | `tests/unit/claim-metrics.test.ts`, `tests/integration/repositories-answer-claims.test.ts` |
| metrics-v3 with historical compatibility | Implemented / Superseded by v4 | `src/core/claimMetrics.ts` added a statement-level block keyed `answer_*`; its denominators were driven by the stored label alone, which is what [v4](evaluator/IMPLEMENTED_METRICS_V4.md) corrects. `metrics-v1`/`metrics-v2`/`metrics-v3` are never recomputed and render from stored snapshots; an absent block renders as "not recorded", never zero | `tests/unit/claim-metrics.test.ts`, `tests/unit/metrics.test.ts`, `tests/unit/report-compatibility.test.ts` |
| Claim-level reporting | Implemented / Validated | Snapshot, report view, and metrics CSV carry the statement block, coverage counts, and limitation lines; the template is `report-template-v4` as of v0.4 and `v1`–`v3` snapshots still render their stored figures | `tests/unit/reporting-claim-level.test.ts`, `tests/integration/reporting-service.test.ts`, `tests/unit/report-compatibility.test.ts` |
| Offline benchmark harness | Implemented / Validated | `src/benchmark/` validates a versioned case format, scores per-label precision/recall with confusion matrices, separates software regression from methodology failure; `npm run benchmark` | `tests/unit/benchmark-validate.test.ts`, `tests/unit/benchmark-scoring.test.ts`, `tests/integration/benchmark-cli.test.ts` |
| Tracked remediation findings | Implemented / Validated | `009_remediation.sql`, `src/core/findings.ts`, `src/persistence/repositories/findings.ts`, findings workspace and retest pages | `tests/unit/findings-lifecycle.test.ts`, `tests/unit/finding-inputs.test.ts`, `tests/integration/findings-workflows.test.ts`, `tests/integration/finding-workflows.test.ts` |
| Longitudinal retest comparison | Implemented / Validated | One shared comparability rule for report and retest, metric polarity per metric, causal-boundary text, append-only comparisons; a measured status requires a stored comparison | `tests/integration/findings-workflows.test.ts`, `tests/integration/finding-workflows.test.ts` |
| Backup coverage of v0.3 tables | Implemented / Validated | All nine new tables in `BACKUP_TABLES`; the manifest is checked against the live schema in both directions | `tests/integration/backup-restore.test.ts` |
| Module-boundary enforcement for the benchmark layer | Implemented / Validated | `scripts/check-boundaries.ts` takes the tree it checks as an argument and knows the `benchmark` layer | `tests/unit/boundaries.test.ts` |
| Documentation-to-code drift guard | Implemented / Validated | The published route map is compared with the registered routes in both directions | `tests/unit/route-map.test.ts` |

### v0.4 additions

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| Claim eligibility (`metrics-v4`) | Implemented / Validated | `src/core/claimEligibility.ts` is the single contract: relevance decides whether a statement asserts anything, the label describes what was asserted, and each of the four statement-level gates returns its own exclusion reason. Enforced again in `src/core/answerClaimInputs.ts`, in the repository transaction and by SQLite triggers, so a refusal, abstention, ambiguity, unrelated remark or voided record cannot enter a factual denominator from any caller | `tests/unit/claim-eligibility.test.ts`, `tests/integration/schema-evaluator-integrity.test.ts`, `tests/integration/answer-claim-workflows.test.ts` |
| Voided statements kept, excluded, and readable | Implemented / Validated | A void keeps the statement, its reason, its assessments and its links visible while removing it from the figures through `CLAIM_VOIDED`; the workspace and the report both state the count | `tests/integration/report-retest-parity.test.ts`, `tests/integration/citation-void-visibility.test.ts` |
| Withdrawn citation lifecycle | Implemented / Validated | Chosen lifecycle: a withdrawn citation retains its mappings, which stop counting with `CLAIM_CITATION_VOIDED`; forced supersession was rejected because it destroys history. The run page shows the reason after the withdrawal | `tests/integration/citation-void-visibility.test.ts`, `tests/integration/schema-evaluator-integrity.test.ts` |
| Decomposition separated from assessment effort | Implemented / Validated | `partiallyDecomposedObservations` was renamed and split: `statementsRecorded`, `statementsFidelityAssessed`, `statementsAttributionAssessed`, `citationMappingsRecorded`, `citationMappingsAssessed` and `partiallyAssessedObservations` are reported separately, so reviewer effort cannot read as AI performance | `tests/unit/claim-metrics.test.ts`, `tests/unit/report-compatibility.test.ts` |
| Retest provenance bound to the status | Implemented / Validated | `011_retest_provenance.sql` stores `focus_metric`, `focus_label`, `rule_version` and both runs' metrics versions; `recordRetestComparison` recomputes the comparison from the persisted runs inside its transaction; four triggers bind a measured transition to a comparison on that finding carrying that outcome | `tests/integration/findings-workflows.test.ts`, `tests/integration/upgrade-v03-to-v04.test.ts`, `scripts/local-workflow.ts` steps 18–19 |
| Comparability completeness | Implemented / Validated | `comparison-rule-v2` also compares recorded `conditions`, and `COMPARABILITY_EXCLUSIONS` names what a local comparison cannot see (capture window, notes, sample size, query text, metrics version). v1 pairs keep their stored meaning | `tests/unit/findings-lifecycle.test.ts`, `tests/unit/reporting-claim-level.test.ts`, `tests/integration/findings-workflows.test.ts`, `tests/integration/report-retest-parity.test.ts` |
| Nested benchmark corpus validation | Implemented / Validated | `src/benchmark/validate.ts` rewritten around a reporting object that walks every nested array and object, imports the core vocabularies instead of restating them, checks cross-field references (statements→propositions→evidence→sources, citations, reviewer labels), and refuses an unknown case version rather than guessing | `tests/unit/benchmark-validate.test.ts`, `tests/unit/benchmark-source-identity.test.ts` |
| Reviewer consensus that cannot be manufactured | Implemented / Validated | Disagreement stays unresolved and is reported per subject; a single reviewer is never treated as consensus; an adjudication applies only to the dimension and subject it names; a genuinely ambiguous case is not scored as ordinary gold; `accuracyClaimable` stays false without reviewed material | `tests/unit/benchmark-scoring.test.ts`, `tests/integration/benchmark-cli.test.ts` |
| Benchmark source identity | Implemented / Validated | `benchmark-case-v2` separates an evidence record from the underlying source it came from (`sourceId`), scores independence by underlying source, and reports records that cannot be used rather than silently dropping them | `tests/unit/benchmark-source-identity.test.ts` |
| Batched statement reads with measured query counts | Implemented / Validated | `assembleClaim`'s per-record loading was replaced by one batched assemble over all claim rows bucketed by observation; the dead per-claim loaders were deleted | `tests/integration/query-counts.test.ts` (statement counts must not grow with record count) |
| Atomic multi-record writes under injected failure | Implemented / Validated | Fifteen write paths tested by failing the second statement or the audit append and confirming nothing persisted | `tests/integration/write-atomicity.test.ts`, `tests/integration/audit-atomicity.test.ts` |
| v0.3 → v0.4 upgrade and backup lifecycle with populated data | Implemented / Validated | A populated v0.3 database upgraded in place keeps its stored snapshots readable, the manifest counts the v0.4 tables, restore into an empty directory works, and restore over live data is refused without `--replace --confirm` | `tests/integration/upgrade-v03-to-v04.test.ts`, `tests/integration/backup-restore.test.ts`, `tests/integration/backup-cli.test.ts` |
| Portable record carries remediation | Implemented / Validated | `project-export-v2` adds findings with their status history, references and recorded comparisons | `tests/integration/project-export-findings.test.ts`, `scripts/local-workflow.ts` step 21 |
| Rendered form actions resolve | Implemented / Validated | Every form on 24 reachable pages is checked against the registered routes, and the workspace's link, mapping, assessment, revise, void and both supersede forms are submitted through the action the page rendered. This is what found the two 404 defects | `tests/integration/form-actions.test.ts` |
| Whole-workflow verification against the running app | Implemented / Validated | `npm run verify:workflow` drives §6's 24 steps through the served forms against a fresh temporary data directory, then backs up, verifies, restores elsewhere, restarts and reads everything back | 25 entries passed, 0 failed, 0 not-run on 2026-11-02 (Windows x64, Node v24.13.1). Since v0.5 it also runs in CI on Linux, macOS and Windows |
| Metric and template version registry | Implemented / Validated | `metrics-v1`…`v4`, `report-template-v1`…`v4`, `comparison-rule-v1`/`v2`, `benchmark-case-v1`/`v2` are declared in one place, and stored snapshots render what they were written with | `tests/unit/report-compatibility.test.ts`, `tests/integration/upgrade-v03-to-v04.test.ts` |

### v0.5 additions (merged to `main` at `d941171`)

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| Version-aware benchmark regression | Implemented / Validated | `src/benchmark/scoring.ts` scores every frozen proposition under **both** `evidence-aggregation-v1` and `-v2`, reporting each verdict plus the corroborating-source count; a case file may carry an optional `canonicalUri` that `v2` uses to collapse two records of one source | `tests/unit/benchmark-evidence-rules.test.ts`, `tests/unit/benchmark-source-identity.test.ts` |
| Local benchmark case-authoring CLI | Implemented / Validated | `src/benchmark/authoring.ts` + `scripts/benchmark-case.ts` (`npm run benchmark:case`) scaffold a non-scoreable template, validate, canonically normalise (byte-stable round-trip), and summarise provenance; a scaffold is refused by `validate` so it cannot enter a scored corpus | `tests/unit/benchmark-authoring.test.ts`, `tests/integration/benchmark-case-cli.test.ts` |
| Accessibility: unique per-form control ids | Implemented / Validated | Shared field components take an optional per-form `scope`, and every repeated renderer on the claim, run, finding and answer-claim pages scopes its ids and label `for` references; a shared check enforces unique ids and resolvable label references | `tests/unit/dom-a11y.test.ts`, `tests/integration/accessibility-v04-states.test.ts` |
| Three-platform CI matrix | Implemented | GitHub Actions runs `npm run check` and the live `verify:workflow` on Node 24 across Windows, Linux and macOS | CI run green across the three runners (verified via `gh` at the v0.5 checkpoint) |
| Bulk-import parser adversarial coverage | Implemented / Validated | The observation-import parser is exercised against malformed / hostile payloads; the import path was confirmed already atomic (no defect to fix) | `tests/integration/*import*` parser cases |

### v0.6 additions (merged to `main` at `2b1ecab`, PR #9; ADR-026 still unaccepted)

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| Blinded reviewer packets with stable content hash | Implemented / Validated (v0.6 merged; ADR-026 unaccepted) | `src/benchmark/review.ts` `contentHash` (key-order-independent SHA-256) and `buildReviewerPacket` emit the frozen input + subjects derived from the input only, omitting gold, annotations, adjudications, stratum, provenance and evaluator output; the `packetHash` detects a changed input | `tests/unit/benchmark-review-packet.test.ts` |
| Separate reviewer submissions | Implemented / Validated (v0.6 merged; ADR-026 unaccepted) | `buildSubmissionTemplate` yields one blank annotation per subject with empty reviewer/timestamp; the reviewer supplies label, rationale, identity and time — nothing is pre-filled or invented | `tests/unit/benchmark-review-packet.test.ts` |
| All-or-nothing safe merge | Implemented / Validated (v0.6 merged; ADR-026 unaccepted) | `mergeSubmission`/`mergeSubmissions` refuse stale hash, wrong case, duplicate reviewer, unknown/repeated subject, out-of-vocabulary label, blank rationale/reviewer/timestamp — leaving the case untouched — and never edit `expected` | `tests/unit/benchmark-review-merge.test.ts` |
| Per-subject disagreement report and scoped adjudication template | Implemented / Validated (v0.6 merged; ADR-026 unaccepted) | `disagreementReport` classifies UNANNOTATED/SINGLE_REVIEWER/UNANIMOUS/ADJUDICATED/UNRESOLVED and never manufactures a consensus; `adjudicationTemplate` lists only unresolved subjects, blank | `tests/unit/benchmark-review-disagreement.test.ts` |
| Guarded adjudication application | Implemented / Validated (v0.6 merged; ADR-026 unaccepted) | `applyAdjudication` accepts a `RESOLVED` outcome only for a subject currently in unresolved disagreement, requires an in-vocabulary label, forbids a label on a `GENUINELY_AMBIGUOUS` outcome, and never edits `expected` — so a disagreement can never be turned into gold by fiat | `tests/unit/benchmark-review-adjudication.test.ts`, `tests/integration/benchmark-review-cli.test.ts` |
| Corpus readiness and provenance audit | Implemented / Validated (v0.6 merged; ADR-026 unaccepted) | `auditCorpus` reports missing strata, missing authorisation/review date, thin review and unresolved disagreement with `accuracyClaimable: false` | `tests/unit/benchmark-review-audit.test.ts` |
| v1/v2 case-reading compatibility preserved | Implemented / Validated (v0.6 merged; ADR-026 unaccepted) | `benchmark-case-v1` and `v2` both validate and flow through packet/submission/merge without a silent version upgrade or gold edit; the case contract and report are unchanged | `tests/unit/benchmark-review-compat.test.ts` |
| Review-workflow CLI subcommands | Implemented / Validated (v0.6 merged; ADR-026 unaccepted) | `npm run benchmark:case -- packet / merge / review / audit / adjudicate` run the workflow over local JSON files; new *artifact* versions in `types.ts`, case contract and report unchanged | `tests/integration/benchmark-review-cli.test.ts` |

### v0.7 additions (merged to `main` at `e72e77a` via PR #10; ADR-027 unaccepted)

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| Reviewer rationale is preserved | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `reviewerLabelFromAnnotation` stores the submitted rationale on the label; v0.6 validated it and then wrote `note: null`, discarding it | `benchmark-label-provenance`, `benchmark-review-merge-provenance`, `benchmark-review-lifecycle` |
| Submission timestamp and packet binding are persisted | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | Each merged label keeps `submittedAt`, `packetHash` and a `submissionHash` of the record it arrived in; v1 stores the human's value as recorded, v2 normalises to UTC | same, plus `benchmark-validate-provenance` |
| Declared reviewer roster is enforced at merge | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `mergeSubmission` refuses a reviewer absent from `provenance.reviewedBy` and never widens it; an empty roster authorises nobody; the merged case now passes `validateBenchmarkCase` with zero issues, which v0.6 could not claim | `benchmark-roster`, `benchmark-review-merge-provenance`, `benchmark-review-lifecycle` |
| Reviewer identity canonicalisation | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `reviewerIdentity` folds case and whitespace everywhere a reviewer is compared, so `Sam`/`sam`/`SAM` cannot pose as two reviewers or duplicate-submit; it proves no independence | `benchmark-reviewer-identity`, `benchmark-scoring-binding` |
| Adjudications bind to their disagreement | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `disagreementHash` covers the frozen input, the subject and every label on it; `applyAdjudication` refuses a drifted binding, and `benchmark-adjudication-v2` templates carry it. A decision that went stale settles nothing and the subject stays unresolved | `benchmark-adjudication-binding`, `benchmark-review-adjudication-stale`, `benchmark-review-disagreement-binding`, `benchmark-batch-cli` |
| One binding resolver for reporting and scoring | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `provenance.resolveSettlingAdjudication` is the single MATCHING/STALE/UNBOUND decision consumed by both `disagreementReport` and `agreementRows`, so the two cannot disagree about whether a subject is settled | `benchmark-scoring-binding` cross-checks both views per subject |
| Legacy unbound adjudications disclosed, not credited | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | An unbound record still settles (v0.6 compatibility) and the non-blocking `allAdjudicationsBound` gate fails while any stands; releases cannot present it as verified provenance | `benchmark-release`, `benchmark-v06-compatibility` |
| Atomic, staged, recoverable batch writes | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `planBatchMerge`/`planBatchAdjudication` are pure and order-independent; the CLI publishes through `<out>.staging/` plus a journal, refuses to write anything when any item (including a malformed file) is refused, and `--recover` rolls back `staged` or completes `committing` to bytes identical to a clean run | `benchmark-batch-plan`, `benchmark-batch-cli`, `benchmark-review-cli` |
| Deterministic corpus releases | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `benchmark-release-manifest-v1` with per-case canonical hashes, a content-derived release id, and no clock, absolute path or machine input; verified by rebuilding under a stubbed clock and working directory | `benchmark-release`, `benchmark-release-cli` |
| Release verification, diffing and gates | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `verify` isolates added/removed/changed/duplicate/contract-drift; `diff` reports case, stratum, authorisation and gate deltas; gates name their own failing cases and are integrity/provenance/completeness only | same, plus `benchmark-release-cli` tamper round trip |
| Locale-independent digests | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | One canonicaliser in `hashing.ts` sorts by UTF-16 code unit, shared by hashing, canonical serialisation and every digest-feeding sort; v0.6 locale-collated digests differ, so an old packet must be re-issued | `benchmark-hashing`, `benchmark-fixture-validity` |
| `benchmark-report-v2` and case-v1/v2 compatibility | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | Report version and its `status` enum unchanged; binding disclosed through additive `adjudicationBinding` / `excludedStaleAdjudication` / `excludedUnboundAdjudication`; new case fields optional, so older files read with no new issue | `benchmark-v06-compatibility` and `benchmark-review-compat` |
| Report version and status vocabulary pinned | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `benchmark-report-v2` keeps its version and every existing `status` value; binding is disclosed by additive fields only | `benchmark-scoring-binding`, `benchmark-v06-compatibility` |
| Read-only roster and release CLIs | Implemented / Validated (v0.7 merged at `e72e77a`; ADR-027 unaccepted) | `npm run benchmark:case -- roster`, `adjudicate --issue`, `--dry-run`, `--allow-partial`, `--recover`, and `npm run benchmark:release -- freeze/verify/diff/gates`; all local files, no network, no clock in the pure layer | `benchmark-roster-cli`, `benchmark-release-cli`, `benchmark-review-lifecycle` |

### v0.8 additions (merged to `main` at `aa73819` via PR #11; ADR-028 unaccepted)

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| One bounded corpus read for all three commands | Implemented / Validated (merged) | `scripts/corpus-io.ts` classifies each entry with `lstatSync`, sorts by code unit, and bounds file count, per-file bytes and total bytes before parsing; the harness's private 57-line loader is deleted | `benchmark-corpus-io`, `benchmark-corpus-io-cli`, `benchmark-corpus-limits` |
| Typed refusals instead of stack traces | Implemented / Validated (merged) | `CorpusReadError.kind` is `directory/symlink/type/count/size/json/depth`; a directory named `*.json` or a symlink is refused by name, and an over-deep document by ceiling | `benchmark-corpus-io-cli` (asserts no `at …ts:line` frame on every command) |
| Symlinked corpus entries refused | Implemented / Validated (merged; exercised on Linux and in Linux/macOS CI, skipped on the Windows development host) | Entry lstat rejects a link before reading, so a corpus cannot pull in material from outside its directory | `benchmark-corpus-io-cli` — skips with its stated reason where the platform refuses to create a link (this host: `EPERM`) |
| A case id must be usable as a file name | Implemented / Validated (merged) | `src/benchmark/naming.ts` is the single rule; `validateBenchmarkCase` reports it and `renderStagedCorpus` throws `UnsafeCaseNameError` — neither layer sanitises an id silently | `benchmark-naming`, `benchmark-validate`, `benchmark-batch-plan`, `benchmark-corpus-io-cli` escape test |
| Execution bound to a frozen release | Implemented / Validated (merged) | `npm run benchmark -- --release <manifest>` verifies the manifest contract and the corpus against it *before* scoring and refuses `CHANGED/ADDED/REMOVED/DUPLICATE/CONTRACT/INVALID/GATE` without writing a report | `benchmark-execution-binding`, `benchmark-execution-lifecycle` |
| Deterministic run receipt | Implemented / Validated (merged) | `benchmark-run-record-v1` binds release id, manifest byte digest, corpus hash, canonical and exact-text report hashes, case count and applicable versions; no clock, path or host, and `sourceRevision` only when supplied | `benchmark-run-record`, `benchmark-execution-lifecycle` |
| Reproducible replay and verification | Implemented / Validated (merged) | `npm run benchmark:verify` re-reads, re-binds, replays scoring through the shared `composeRunReport`, and names each disagreeing field; a reformat is a note, a content change is a failure | `benchmark-verify-record`, `benchmark-execution-lifecycle` tamper matrix |
| Atomic, refuse-by-default publication | Implemented / Validated (merged) | `scripts/artifact-io.ts`: temp write + `renameSync`, existing target refused unless `--overwrite` (naming the digest), staged directory batch with rollback; report, manifest, snapshot, packet, normalise, `--issue`, scaffold and receipt all use it | `benchmark-artifact-io`, `benchmark-publication-cli` |
| Corpus digests built by one pipeline | Implemented / Validated (merged) | `composeRunReport` owns the file and case digests the harness used to build inline, so a replay cannot drift from the run it attests | `benchmark-v06-compatibility`, `benchmark-cli` byte-identity |
| `benchmark-report-v2` left byte-frozen | Implemented / Validated (merged) | No field added and no key reordered; the digest pinned from the merged v0.7 code path is asserted on every run, and the binding lives in the receipt instead | `benchmark-report-compatibility` |
| Byte ceilings unified across commands | Implemented / Validated (merged, deliberate behaviour change) | The per-file ceiling the harness already applied now applies to `benchmark:case` and `benchmark:release` too; no limit was loosened | `benchmark-corpus-io-cli` (same refusal words on all three) |

### After v0.8 (ADR-029; on a branch, not merged)

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| Fabricated-source and prompt-injection strata | Implemented / Validated; no real case exists | Two entries appended to `BENCHMARK_STRATA` in `src/benchmark/types.ts`; `STRATA-DRIFT` in `verifyRunRecord` | `tests/unit/benchmark-adversarial-strata.test.ts`, `tests/unit/benchmark-report-compatibility.test.ts` |

### v0.9 additions (on a branch, not merged; ADR-030 to ADR-036 unaccepted)

| Capability | Status | Implementation | Verification |
|---|---|---|---|
| Crawler-policy check from supplied files | Implemented / Validated on supplied text only | robots.txt per RFC 9309, sitemap reading, dated crawler list; `src/website/robots.ts`, `sitemap.ts`, `crawlers.ts`, `sitePolicy.ts`, migration 012 | `tests/unit/website-*.test.ts` for each module, `tests/integration/site-policy-workflows.test.ts` |
| Citation to source | Implemented / Validated | A person records which source a cited page is; `src/core/citationSources.ts`, migration 013 | `tests/unit/citation-sources.test.ts`, `tests/integration/citation-source-workflows.test.ts` |
| Disputes and appeals | Implemented / Validated | Append-only review events for six kinds of record; a contested achievement cannot be approved or exported; `src/core/disputes.ts`, migration 014 | `tests/unit/disputes.test.ts`, `tests/integration/dispute-workflows.test.ts` |
| Later looks at a source | Implemented / Validated | Append-only checks, a review-due list, a notice on claims; `src/core/sourceReview.ts`, migration 015 | `tests/unit/source-review.test.ts`, `tests/integration/source-review-workflows.test.ts` |
| Possible duplicate sources | Implemented / Validated; advisory | Same address or long identical excerpt; `src/core/duplicateSources.ts` | `tests/unit/duplicate-sources.test.ts` |
| Report template v5 and redacted sharing | Implemented / Validated | Disputes, cited pages and crawler policy in reports; a copy with chosen text withheld; `src/reporting/redaction.ts`, `src/app/routes/reportShare.ts` | `tests/unit/report-redaction.test.ts`, `tests/integration/report-share-workflows.test.ts` |
| Change over time | Implemented / Validated | Comparable runs side by side; `src/core/runSeries.ts`, `src/app/routes/trends.ts` | `tests/unit/run-series.test.ts`, `tests/integration/trend-workflows.test.ts` |
| Repeat a run; capture file | Implemented / Validated | `src/app/captureTemplate.ts`, `src/app/views/runComparability.ts` | `tests/integration/run-repeat-workflows.test.ts` |
| Search | Implemented / Validated | Fifteen kinds of current record; `src/core/textSearch.ts`, `src/persistence/repositories/search.ts` | `tests/unit/text-search.test.ts`, `tests/integration/search-workflows.test.ts` |
| Complete activity log | Implemented / Validated | Pages, a filter, and every event in the project export | `tests/integration/activity-paging.test.ts` |
| One writer per benchmark output | Implemented / Validated | `scripts/output-lock.ts` | `tests/integration/benchmark-output-lock.test.ts` |
| Reviewer agreement and collection plan | Implemented / Validated on fixtures; no real corpus exists | `src/benchmark/agreement.ts`, `src/benchmark/collection.ts` | `tests/unit/benchmark-agreement.test.ts`, `tests/integration/benchmark-planning-cli.test.ts` |
| Narrow screens, contrast, keyboard | Implemented / Checked in Chromium | `src/app/assets/app.css`, scrolling boxes that take focus | `tests/unit/theme-contrast.test.ts`, `tests/helpers/dom-a11y.ts` |

## 2. Product requirement mapping

| Requirement | Status | Notes |
|---|---|---|
| FR-001: accept URL, claims, intended outcome, optional evidence | Partial | Project URL, claim, time scope, intended meaning, and evidence excerpts are accepted. Evidence file upload is limited to HTML audits; arbitrary artifact upload is not implemented. |
| FR-002: URL-only, claim-only, combined intake; no fabrication | Implemented | Empty/claim-only/URL-only data is allowed; empty states are explicit. |
| FR-003: atomic propositions with scope/time/units/evidence needs | Implemented | Manual decomposition; no model-generated decomposition. |
| FR-004: identity/account/project/authorship/contribution distinctions | Partial | Entity identity status, method, scope, and achievement contributor-role records exist. Account-control verification and authenticated reviewer identity remain absent. |
| FR-005: supported URLs/files/size limits | Partial | HTTP(S) URLs validated; HTML only for uploads; no general file ingestion. |
| FR-006: source descriptor and provenance | Implemented | Canonical URL optional, retrieval time, type, publisher/author, language, access route, independence, digest. |
| FR-007: evidence relations | Implemented | Supports, contradicts, qualifies, contextualizes, does not address, unavailable. |
| FR-008: preserve contradictions and unknowns | Implemented | Coexisting active relations; rule and report preserve both; unknown states explicit. |
| FR-009: source-linked verdict rationale | Implemented | Every relationship has a reviewer rationale; reports link evidence rows and assessment rationale. |
| FR-010: human correction/adjudication with audit | Partial | Supersession, append-only assessments, audit events, and dispute review events with appeal exist. Reviewer identity authentication does not. |
| FR-011: generate achievement page/metadata | Partial | Local structured achievement revisions, preview, and downloadable HTML/JSON-LD after approval exist. No publication, CMS, canonical URL, sitemap, or remote write is implemented. |
| FR-012: copy/paste, CMS, API integration | Not implemented | No publication path. |
| FR-013: structured data/visible content consistency | Partial | Achievement exports generate JSON-LD from the same view as the visible page and refuse mismatched output; there is no remote page publication. |
| FR-014: crawler access checks | Partial | In-document robots meta, and robots.txt and sitemap text the operator supplies; nothing is fetched. |
| FR-015: never claim caching/indexing without evidence | Implemented | All network/index/cache states are unavailable and disclosed. |
| FR-016: provider adapters | Not implemented | Intentionally prohibited in this milestone; no fake adapters. |
| FR-017: store model/API/tools/locale/timestamp | Partial | Run/observation records model/interface labels, grounding mode, locale, region, capture time, and conditions. API version and verified model identity are not available. |
| FR-018: preserve raw answers and citation metadata | Implemented | Raw answer and citations preserved; citation availability has explicit states. |
| FR-019: separate mention/citation/fidelity/attribution | Implemented | Four observation dimensions plus coverage; no composite. |
| FR-020: denominators, sample sizes, coverage, uncertainty | Implemented | Explicit numerators/denominators/exclusions; no confidence intervals by design. |
| FR-021: repeated runs and non-comparability | Implemented | Query-set cloning; comparisons only when query set and config match; open/cancelled excluded from metrics. |
| FR-022: no scraping/circumvention | Implemented | No network client exists. |
| FR-023: report sections | Implemented | Scope, method, coverage, findings, metrics, remediation, comparisons, limitations. |
| FR-024: trace findings to evidence or state insufficiency | Implemented | Evidence rows, observation assessments, and explicit unknown/insufficient states. |
| FR-025: distinguish observation, inference, recommendation | Implemented | Recorded facts, rule/human conclusions, and suggestions are labelled separately. |
| FR-026: no guarantee of future answers/caching | Implemented | Report limitations and UI copy state this. |
| FR-027: version/date information | Implemented | Methodology, evidence rule, metrics, snapshot, template, audit, query-set, and run versions/dates. |

## 3. Non-functional requirements

| Requirement | Status | Notes |
|---|---|---|
| Reproducibility | Implemented | Immutable claim revisions, run configs, query sets, raw observations, report snapshots, version IDs. |
| Security | Implemented for local scope | SSRF is absent because there is no outbound client; local controls are tested. Not a multi-user/network security review. |
| Privacy | Implemented for local scope | Data-local by default, export/delete, no telemetry or provider transfer. Retention policy and encryption at rest are not implemented. |
| Reliability | Implemented / Validated | Transactions, foreign keys, triggers, checksummed migrations, explicit errors, validated backup/restore with safety copy. No crash-recovery, scheduling, retention enforcement, or encryption at rest. |
| Explainability | Implemented | Rule counts/notes, human rationale, metric definitions/exclusions, limitations. |
| Accessibility | Partial / locally checked | Semantic HTML, labels, skip link, text badges, keyboard-native controls, automated structural checks. No screen-reader audit. |
| Portability | Implemented | Provider-independent core; SQLite local data. |
| Extensibility | Partial | Provider contracts are documented only; adding an adapter requires a new ADR and tests. |
| Cost controls | Not applicable | No paid or external calls. |
| Localization | Partial | Locale/region are explicit fields; UI is English only. |

## 4. Acceptance criteria for the initial usable release

The local milestone's end-to-end path is validated: create a project, record claims and evidence, record genuine manual observations, decompose answers into statements, perform transparent assessments, compute defined metrics, generate a reproducible report, track a finding, compare a later capture against it, and export everything. As of v0.4 that path is verified by driving the forms the running application serves (`npm run verify:workflow`, 25 entries passed, none left not-run), not only by tests that call routes directly — which is how two workspace forms returning 404, an invisible citation withdrawal reason, and a project export missing the remediation backlog were found and fixed. Provider testing is intentionally absent.

The broader Product Requirements acceptance criterion that includes “run at least one supported search-grounded provider test” is **not met and is out of scope for this milestone**. No provider is advertised as supported. This repository must not be described as satisfying that criterion.

## 5. ADR implementation status

| ADR | Implementation | Validation |
|---|---|---|
| ADR-008 single-package TypeScript | Implemented | Boundary test, typecheck, build-free server boot |
| ADR-009 deterministic evidence aggregation | Implemented | Evidence unit tests, report tests |
| ADR-010 manual observations only | Implemented | Run/repository/HTTP tests; no provider code |
| ADR-011 local HTML-only analysis | Implemented | Website and audit upload tests |
| ADR-012 loopback single-operator security | Implemented | Config, host, CSRF, body, CSP, upload tests |
| ADR-013 immutable report snapshots | Implemented | Reporting, repository, HTTP immutability tests |
| ADR-014 metrics-v2 intent-group coverage | Implemented | `tests/unit/metrics.test.ts`; stored v1 snapshots re-rendered in `tests/unit/report-compatibility.test.ts` |
| ADR-015 recorded-relationship wording | Implemented | `tests/unit/vocabulary.test.ts`, `tests/unit/evidence.test.ts` |
| ADR-016 local achievement records and approval | Implemented | `tests/integration/achievement-workflows.test.ts`, `tests/unit/achievement-export.test.ts` |
| ADR-017 validated local backup and restore | Implemented | `tests/integration/backup-restore.test.ts`, `tests/integration/backup-cli.test.ts` |
| ADR-018 answer-statement decomposition | Implemented, and corrected in v0.4 | The label field, not the relevance field, was driving statement denominators; the eligibility contract now makes relevance authoritative for whether a statement asserts anything. **Status remains Proposed** | `tests/unit/claim-eligibility.test.ts`, `tests/integration/schema-evaluator-integrity.test.ts` |
| ADR-019 metrics-v3 claim-level block | Implemented, superseded by v4 | Stored `metrics-v3` snapshots render their recorded figures and are never recomputed. **Status remains Proposed** | `tests/unit/report-compatibility.test.ts` |
| ADR-020 offline benchmark harness | Implemented | No dataset ships with it; the harness reports structural readiness only. **Status remains Proposed** | `tests/integration/benchmark-cli.test.ts` |
| ADR-021 remediation findings and retest | Implemented, with an appended amendment about the template version it claimed | See the amendment: `report-template-v3` already existed under ADR-019, and v0.4 moved the current template to v4. **Status remains Proposed** | `tests/integration/findings-workflows.test.ts` |
| ADR-022 benchmark module layer | Implemented | Boundary enforcement covers `src/benchmark`. **Status remains Proposed** | `tests/unit/boundaries.test.ts` |
| ADR-023 claim eligibility and metrics-v4 | Implemented, **Proposed** — awaiting owner review | Four-layer enforcement plus the separate review-progress counts | `tests/unit/claim-eligibility.test.ts`, `tests/integration/report-retest-parity.test.ts` |
| ADR-024 retest provenance and comparability | Implemented, **Proposed** — awaiting owner review | Durable focus metric and rule version, comparison recomputed in the write transaction, status bound to the cited comparison by trigger | `tests/integration/upgrade-v03-to-v04.test.ts`, `scripts/local-workflow.ts` steps 18–19 |
| ADR-025 corroboration by underlying source | **Proposed** — `evidence-aggregation-v2` implemented and tested, **not the default** | The rule lives behind the versioned `deriveEvidenceStatus(relationships, ruleVersion)` entry point: a `RELATED` supporting record never adds a source and two records sharing one normalised canonical URI collapse to one underlying source; the status precedence is unchanged and the `v1` figure is disclosed via `apparentCorroboratingSourceCount`. The canonical URI is threaded through the live read path, the achievements query and the report mapper. `EVIDENCE_RULE_VERSION` stays `v1`, so no live report or stored snapshot changes until the owner accepts the ADR and flips the one-line default | `tests/unit/source-identity.test.ts`, `tests/unit/evidence-aggregation-v2.test.ts` (fail against `v1`), `tests/integration/repositories-evidence.test.ts` (DB-to-core) |
| ADR-026 benchmark review workflow | Implemented and merged as v0.6, **Proposed** — awaiting owner review | Blinded reviewer packets bound to a stable content hash, separate submissions, all-or-nothing merge that refuses stale/duplicate/mismatched/out-of-vocabulary input without editing gold, per-subject disagreement that never manufactures consensus, and a corpus readiness audit that keeps `accuracyClaimable: false`. New *artifact* versions only — the `benchmark-case-v1`/`v2` contract and `benchmark-report` are unchanged, so no corpus migration and no default change | `tests/unit/benchmark-review-*.test.ts`, `tests/integration/benchmark-review-cli.test.ts` |
| ADR-027 review provenance and corpus releases | Implemented and merged as v0.7, **Proposed** — awaiting owner review | `tests/unit/benchmark-release.test.ts`, `tests/integration/benchmark-review-lifecycle.test.ts`, `tests/integration/benchmark-batch-cli.test.ts` |
| ADR-028 release-bound execution and artifact I/O | Implemented and merged as v0.8, **Proposed** — awaiting owner review | `tests/integration/benchmark-execution-lifecycle.test.ts`, `tests/unit/benchmark-verify-record.test.ts`, `tests/unit/benchmark-artifact-io.test.ts` |
| ADR-029 adversarial benchmark strata | Implemented on a branch, **Proposed** — awaiting owner review | `tests/unit/benchmark-adversarial-strata.test.ts` |
| ADR-030 to ADR-036, local core v0.9 | Implemented on a branch, **Proposed** — awaiting owner review | See the v0.9 table above |

The ADRs remain **Proposed** in the index pending owner review; implementation does not equal owner acceptance.

## 6. Explicitly not implemented

- LLM/provider/search integrations, credentials, cost accounting, or live tests.
- Remote URL fetching, crawling, retrieval of robots.txt or sitemaps (supplied text is checked), link health checks, or rendered-page analysis.
- Public achievement pages or URLs, remote JSON-LD publication, sitemap generation, CMS/API publication, or remote rollback (local approved HTML/JSON-LD export exists).
- User accounts, authentication, tenant isolation, roles, OAuth, billing, quotas, analytics, or scheduled jobs.
- Benchmark/gold-set validation, calibration, confidence intervals, or composite scoring.
- Retention tables.
- Email/notifications, attachments beyond HTML audit uploads, or PDF parsing.

## 7. Next steps

1. Owner review and acceptance or modification of ADRs 008–036. ADR-018 through ADR-024 and the new ADR-026, ADR-027 and ADR-028 are still **Proposed**, and v0.4–v0.8 did not change that; implementation is not approval.
2. Use the v0.6 review workflow (ADR-026) to recruit real reviewed benchmark cases: issue blinded packets, collect at least two independent operator-asserted reviewers per high-impact subject, merge the submissions, and record observed disagreement and human adjudication. Until that material exists no accuracy figure can be stated, and the harness and the audit will both keep saying so.
3. Owner decision on ADR-025: `evidence-aggregation-v2` is implemented and tested behind the versioned entry point, but `evidence-aggregation-v1` remains the default, so material recorded under two identifiers, or as `RELATED`, still counts twice in live reports until the owner accepts the ADR and flips `EVIDENCE_RULE_VERSION`. ADR-025 also describes verdict changes the implemented rule cannot produce; see [Project State and Handoff §7](PROJECT_STATE_AND_HANDOFF.md) before deciding.
4. Add screen-reader, real-phone and Safari/Firefox testing; Chromium was checked in v0.9. `npm run verify:workflow` is now executed by CI on Node 24 across Ubuntu, Windows and macOS (see the session reports for the per-job results), so the remaining gap is assistive-technology and browser checking, which no automated job here performs.
5. Implement retention/deletion policy and backup guidance beyond the local copy procedure.
6. If provider or remote website work is authorized, add capability declarations, terms review, SSRF/network isolation, and live validation under new ADRs.
7. Review the local achievement workflow and decide whether a future publication milestone is authorized; publication requires a new ADR, destination control, rollback, and correction/dispute handling.

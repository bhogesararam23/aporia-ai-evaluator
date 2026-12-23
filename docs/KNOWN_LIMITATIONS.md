# Known Limitations and Out-of-Scope Behavior

- Status: Current as of local core v0.9 (on a branch, not merged)
- Date: 2026-12-23

This document prevents the implementation from being mistaken for the complete product or a production-ready system. It should be updated whenever a milestone closes one of these gaps.

## 1. No provider, LLM, search, or remote integrations

- Aporia does not call any AI provider, search API, model, embedding service, or cloud function.
- There is no scraping, browser automation, headless rendering, crawling, or remote website fetching.
- No provider capability is advertised as supported. Provider/model/interface labels in a run are operator-supplied strings, not verified integrations.
- Manual observations are the only answer source. Results are limited to what an operator actually captured and recorded.
- No automatic query generation, answer extraction, semantic matching, or model-assisted judgment exists. Human assessments are explicit; the evidence summary is a transparent rule over human-recorded relationships.

## 2. No publication or discovery control

- Achievement records are local structured revisions with a preview and downloadable HTML/JSON-LD after explicit approval. No achievement page is published, no remote file is written, and no canonical URL, sitemap, indexing, or provider submission exists.
- No JSON-LD publication, sitemap submission, canonical redirect, CMS, or Git patch integration exists.
- Local HTML analysis, and since v0.9 the crawler-policy check, inspect only text the operator supplies. HTTP status, effective headers, redirects, the live robots.txt and sitemap, TLS, live link health, rendering, indexing, caching, model memory, and provider citations are unavailable, not passed. A page that robots.txt allows has not thereby been crawled, and a crawler may ignore the file.
- Aporia cannot force any system to crawl, index, retain, recommend, or cite content, and does not suggest otherwise.

## 3. Evaluator validity is not established

- Fabricated-source and prompt-injection cases are now required strata (ADR-029), but none has been collected. Since `metrics-v5` a reviewer can record that a cited source was looked for and not found, and it counts as a citation that supports nothing (ADR-037). The label is only as good as the search behind it.
- A run receipt written before ADR-029 does not verify on a later build; `benchmark:verify` reports `STRATA-DRIFT`.
- No human-reviewed gold set, benchmark, inter-rater study, calibration, or independent validation has been completed.
- The evidence rule is transparent but unvalidated; the quality of its output depends on human classification quality.
- Human reviewer labels are asserted local labels, not authenticated identities.
- No confidence intervals are computed for evaluator figures. Samples are purposively selected and repeated responses to one query can be correlated. `benchmark:case plan` prints an interval to show how little a planned sample could establish; it describes no result.
- No composite score exists. A future composite would require an ADR, calibration, missing-data policy, and misuse review.
- Metrics cannot be generalized to all AI systems, regions, languages, or future provider behavior. Provider output is an observation under one recorded configuration.
- The `metrics-v4` eligibility correction is a correctness fix, not validation evidence. Refusals, abstentions, ambiguities, unrelated remarks, reviewer descriptions of omissions and voided records no longer enter factual denominators, so a rate means what it claims; that still says nothing about whether reviewers classified the underlying statements well. Nothing in this repository has measured agreement between reviewers, and no accuracy figure is established or claimed.
- The v0.6 offline review workflow (ADR-026: `benchmark:case packet/merge/review/audit/adjudicate`) gives a real review reproducible, blinded mechanics, but it is a tool, not a result. No packet has been issued to a live reviewer and no gold corpus ships. The workflow keeps `accuracyClaimable: false` by construction; it never fabricates a reviewer, timestamp, permission or label, never turns an unresolved disagreement into gold (a `RESOLVED` adjudication is accepted only for a subject that actually split, and a `GENUINELY_AMBIGUOUS` one may carry no label), and reviewer independence is still unverifiable because the local app has no authentication. The content hash proves only that a submission matches the frozen input the packet was built from — not that a second human independently produced it.
- The v0.7 changes (ADR-027) make a review attributable and a corpus releasable; they do not make it valid. A merged label now keeps the reviewer's own rationale, their supplied timestamp and the packet hash it was bound to, so "who decided what, when, against which frozen input" is recoverable — but every one of those values is still human-supplied, the roster in `provenance.reviewedBy` is a statement the operator makes rather than an identity the system verifies, and canonicalising a name only prevents one person being counted twice by respelling it. No real reviewer, review, timestamp, label or authorisation has been produced by this repository.

## 4. Identity, attribution, and trust limits

- Identity statuses are `UNVERIFIED` or `SELF_DECLARED`; no account control, domain control, or independent identity verification exists.
- Attribution assessment covers the answer’s named entity, role, and source only as recorded by a reviewer. It does not establish legal authorship, ownership, or sole credit.
- Supporting and contradictory evidence can coexist. A `SUPPORTED_WITHIN_SCOPE` rule result is not universal proof.
- Disputes can be recorded, reviewed, decided and appealed since v0.9, by the same single operator who wrote the record. There is no public complaint route, no independent reviewer assignment, and an upheld dispute corrects nothing by itself or recalls a file already exported.

### 4.1 Achievement-record and approval limits

- Contributor names, roles, contribution statements, claim support states and evidence links are operator records. They are not identity or account-control verification, ownership proof, independent corroboration, or a guarantee of sole credit.
- Approval is a local operator action bound to one revision's content hash. It is not a publication, a legal or ethical review, an endorsement, or a guarantee that linked evidence is true.
- HTML and JSON-LD exports are generated only from an approved current revision. Their visible and structured values are checked for consistency, but the file does not guarantee that any search engine or AI system will crawl, index, cite, retain, or recommend it.
- There is no public page, public URL, correction portal, or remote publication path. Downloading an export is the end of the implemented workflow.
- A new revision is a draft and requires a new approval; approval never carries forward.

## 5. Platform and operations limits

- Single local operator, single process, one loopback host; no authentication, authorization, role separation, or multi-tenancy.
- No remote access, TLS, reverse proxy, rate limiting, or production hardening.
- SQLite via `node:sqlite` is experimental in the tested Node release. Schema and driver compatibility should be rechecked on Node upgrades.
- Backup and restore are implemented as offline local commands with validation, a manifest and a pre-restore safety copy. There is no scheduled backup, retention enforcement, encryption at rest, remote backup, or disaster recovery. Backups are unencrypted and are not tamper-proof against an attacker who can rewrite both the database and its manifest.
- Project deletion removes local records and audit events. Exported files are outside Aporia’s control.
- The application may display sensitive claims, answers, evidence excerpts, and HTML snapshots. Reports and project exports require user judgment before sharing.

## 6. Input and parsing limits

- Only HTML files (`.html`/`.htm`) can be uploaded for local analysis. PDFs, office documents, images, archives, and arbitrary files are not supported.
- HTML is parsed with `parse5`; scripts are never executed. Client-side-rendered content is not observed. The visible-text heuristic is disclosed and not a rendering test.
- JSON-LD alignment checks simple declared names/headlines against visible text. It cannot establish semantic truth or schema validity for every vocabulary.
- Observation JSON import accepts a bounded array of documented objects. It does not parse arbitrary provider exports.
- No OCR, language detection, translation, or multilingual UI beyond explicit locale fields.

## 7. User experience and accessibility limits

- The UI is English-only and server-rendered; there is no JavaScript interactivity.
- Automated structural accessibility checks pass for the tested pages, but no screen-reader, keyboard-only user study, mobile device, or cross-browser audit has been completed. The v0.5 shared checks additionally assert every `<a href>` has an accessible name and no element uses a positive `tabindex`; both pass.
- **Fixed in local core v0.5: duplicate field ids where the same form is rendered once per record.** Previously the shared field helpers emitted a static `field-<name>` id for every instance, so a page with several citation/statement/proposition forms repeated ids (observed up to 11 times) and every `<label for>` / `aria-describedby` but the first resolved to the wrong control — a silent loss for screen-reader and keyboard users that the functional suite never caught, because fields post by `name`. Field components now take an optional per-form `scope`; every repeated-form renderer passes one, and the shared accessibility checker enforces that ids are unique and every `label[for]` resolves. Regression coverage lives in `tests/unit/dom-a11y.test.ts`.
- Some long forms are necessarily dense (especially proposition decomposition and observation entry). They prioritize completeness over a guided wizard.
- Error summaries are textual and server-rendered; there is no client-side field focus management beyond native HTML and links.
- In v0.9, 39 pages were checked in Chromium by script, in light and dark, at 1280 and 320 pixels, for text contrast, sideways scrolling, keyboard-reachable scrolling boxes and visible focus. Safari, Firefox, real phones, zoom and screen readers were not checked. The script needs a browser and is not part of the repository; the parts that need none run as tests.

## 8. Reporting and governance limits

- Reports are project snapshots; there is no scheduled monitoring, alerting or retest notification. The change-over-time page shows runs the operator captured; it computes no trend.
- Comparisons are limited to identical query-set versions and declared provider configuration. Deltas are descriptive, not causal.
- Findings are tracked work items with an owner **label**, a status lifecycle, and a retest comparison, but they are not a project-management system: there are no due dates, no assignments, no notifications, and no accounts, so nothing verifies who owns or changed a finding. A measured status (`improved`, `unchanged`, `regressed`, `unable to verify`) requires a stored comparison; `unable to verify` is a respectable outcome and is never rendered as fixed.
- A retest compares two captures the operator made by hand. Creating `retest required` schedules nothing and calls no provider; if no later run exists, there is nothing to compare.
- Remediation suggestions are derived from recorded gaps and findings. A suggestion becomes a tracked finding only when somebody raises one; the report does not open findings by itself, and a finding raised from a suggestion records the suggestion key rather than a decision that the suggestion was correct.
- A report export holds all recorded material. Since v0.9 a separate copy can be made with chosen kinds of text, and chosen words, withheld. That copy is not anonymised: claims, questions and figures stay, and the operator has to read it before sharing. Aporia controls neither who receives a file nor what happens to it.
- A later look at a source records what a person saw. Aporia opens no address, so a source nobody has looked at again may have changed without notice. The duplicate notice compares addresses and long excerpts only.
- No license is declared. No legal, privacy, consumer-protection, or regulatory review has been completed.
- The repository is not production-ready, independently audited, or backed by verified CI/release controls merely because checks pass locally.

## 9. Missing domain entities and workflows

The following data-model concepts are documented in the baseline but are not implemented in any local core release through v0.9:

- public achievement pages, public URLs and publication statuses (local achievement records and approved exports exist);
- public report sharing and unguessable links;
- review by an authenticated or independent person (disputes and appeals are recorded since v0.9 by the operator);
- provider capability records;
- automatic citation-to-source resolution (since v0.9 a person can record which source a cited page is; nothing is fetched);
- scheduled provider tests and monitoring;
- accounts, organizations, plans, billing, and quotas.

Implemented later, with their own limits:

- **Remediation work-item tracking** exists from v0.3 as tracked findings (`009_remediation.sql`), with pointers, an append-only history, and stored retest comparisons. It carries no due dates, notifications, or identities.
- **Benchmark and gold-set management** exists from v0.3 as an offline file format with validation and scoring (`src/benchmark/`, `npm run benchmark`). It manages **no dataset**: there are no gold cases in this repository, no published corpus, and no measured agreement figure. Until a real annotator records labels, the harness is a machine that can score a comparison, not evidence that the evaluator is correct.
- **Answer-statement decomposition** exists from v0.3 (`008_answer_claims.sql`). A statement is what a reviewer says the answer asserted: extraction is manual, the raw answer is never edited, and a statement whose quote cannot be located is stored as a reviewer description rather than as a quote.
- Observation-level attribution still uses the v0.2 labels (`correct`, `partially correct`, `incorrect`, `not addressed`, `not assessable`). The finer distinctions — right person with the wrong role, false sole credit, collaborative or organisational contribution — exist only at statement level, so an answer-level rate cannot express them.
- A statement-level metric appears in a report only when the answers were decomposed. Its absence means "not recorded"; it is never reported as zero, and a change in how much of the answer a reviewer decomposed is reported as context rather than as improvement.
- **Withdrawn records are excluded, not deleted.** A voided statement stays readable with its reason, its assessments stay on the record, and both leave the current figures through a named exclusion reason. The same applies to a citation: withdrawing one keeps its mappings visible, and the report states that those mappings support nothing in the current figures. Earlier metric versions are never recalculated with these rules; a `metrics-v3` snapshot renders the numbers it was written with.
- **The default rule, `evidence-aggregation-v1`, counts distinct underlying-source identifiers, not distinct sources.** Two records that share an identifier, or one record reused across propositions, collapse to one; two copies of the same material filed under different identifiers, or material recorded as `RELATED` rather than `INDEPENDENT`, still count as two and can inflate apparent corroboration. `evidence-aggregation-v2` (ADR-025) now implements the fix — a `RELATED` supporting record never adds a corroborating source and two source records that share one normalised canonical URI collapse to a single underlying source, with the status precedence unchanged and the `v1` figure disclosed — but under `v2` as built only the source count, rationale and notes change, never the status, which conflicts with the effect ADR-025 describes (see [Project State and Handoff §7](PROJECT_STATE_AND_HANDOFF.md)), and it sits behind the versioned `deriveEvidenceStatus(relationships, ruleVersion)` entry point and is **not the default**: `EVIDENCE_RULE_VERSION` stays `v1` until the owner accepts ADR-025, so live reports and stored snapshots are unaffected. Because it changes a stored verdict's figure, it needed its own version rather than an edit here, exactly as planned.
- **Remediation provenance is durable but local.** A comparison stores its focus metric, both runs' metric versions and the rule version, is recomputed inside its own write transaction, and a measured status is accepted only against a comparison on that finding which carries that outcome. None of this establishes that a change caused the movement; the comparison is an association between two captures, and conditions outside Aporia's view may have changed.
- **The portable record is now `project-export-v2`.** It carries the findings, their status history and their recorded comparisons, which `v1` omitted. An export taken before this change does not contain them, so restoring an old export and expecting a backlog is a difference between the formats, not a lost record.
- **`npm run verify:workflow` covers one server and one operator.** It runs locally and, since v0.5, in CI on Linux, macOS and Windows with Node 24. It submits the served forms over HTTP; it is not a browser, so it says nothing about rendering, keyboard use or assistive technology.

## 10. Appropriate use of this milestone

Use the local core to:

- document a real claim and inspectable evidence;
- record a real manually captured answer and classify it transparently;
- inspect supplied HTML for in-document discoverability signals;
- generate a reproducible local report that states what was and was not tested.

Do not use it to:

- claim provider coverage, indexing, caching, or citation guarantees;
- claim universal truth or AI-quality scores;
- publish accusations or sensitive personal data without review and authorization;
- substitute for legal, scientific, identity, or security verification.

## 11. Review provenance, adjudication binding and corpus release limits

- **A hash is not authenticity.** Case, packet, submission and release digests are canonical SHA-256 over recorded content. They detect that a file changed. They cannot show a reviewer was a real second person, that material is genuine, or that nothing was fabricated before it was hashed — a manifest over invented labels is a faithful digest of invented labels.
- **Readiness is not accuracy.** Release gates cover validity, duplicate ids, storage authorisation, review dates, roster conformity, stale decisions, annotation coverage, reviewer counts and unresolved disagreements. All of them passing means the corpus is internally consistent and reviewed as declared. `accuracyClaimable` is the literal `false` in every manifest, audit and report, and no gate, coverage figure or agreement rate changes it.
- **An unbound legacy adjudication is honoured, not verified.** A decision recorded before bindings existed still settles its subject so older cases keep working, and `allAdjudicationsBound` fails (non-blocking) while any such record stands, so a release cannot be described as provenance-verified without re-adjudicating it.
- **A stale binding settles nothing.** When reviewers move after a decision is filed, that decision is reported `STALE` and the subject stays unresolved. The tool cannot tell whether the move was a reviewer legitimately reconsidering or an edit that should not have happened; it only detects that the recorded split is no longer the one the decision named.
- **A release is not a publication or a registry.** It is a local JSON manifest. Nothing is signed, timestamped, published, or externally attested; anyone with the files can recompute them, and anyone with write access can rewrite the corpus before the next freeze.
- **Atomic batches protect the corpus, not the reviewer.** Staging plus a journal makes an interrupted import recoverable and prevents a partial apply, but it does not verify that a submission is honest; a refusal is a content and provenance check, not an authenticity check.
- **The default changed.** Batch writes are atomic from v0.7, so a previously working script that relied on partial application now exits non-zero and writes nothing; `--allow-partial` restores it explicitly.
- **Digest compatibility break, in practice empty.** Ordering that reaches a hash is now by code unit rather than locale collation, so v0.6-computed packet and case hashes differ from v0.7 ones and a packet issued before the change must be re-issued. No such packet exists, because no review has been run.
- **The release layer has never frozen real material.** Its fixtures are synthetic; `benchmark:release` has not been run against a corpus of genuine reviewed cases, because none exists yet.

## 12. Release-bound execution, run receipt and I/O hardening limits

- **A receipt proves construction, not truth.** `benchmark-run-record-v1` shows that this build scored a corpus matching a given manifest and produced a given report, under named contract versions. It cannot show the material is genuine, that two reviewer names are two people, or that a reviewer existed. Verification recomputes digests; it performs no authentication, because local core has none.
- **A report can still be run unbound.** `--release` is opt-in so CI and existing invocations keep working; an unbound run is recorded as `notReleaseBound: true` with `releaseId: null` rather than refused. A receipt over an unbound corpus is a reproducibility record, not a claim that the corpus was frozen.
- **Source revision is operator-asserted, and usually absent.** `--source-revision` stores exactly what an operator typed; it is never looked up, inferred, or validated against a repository. `null` means none was supplied, which is not the same as "the run was not from this commit".
- **Report bytes still depend on collation.** `benchmark-report-v2` is deliberately byte-frozen, and its serialiser still sorts keys with `localeCompare`, so the same report can serialise differently across builds — the first divergence is `subjectsWithout` versus `subjectsWithTwoDistinctReviewers`. Verification therefore compares the receipt's canonical content hash; a text-only difference on replay is reported as `serialisation-order difference only`, not as tampering. Stored reports remain byte-identical; byte-level report comparison across machines is still not the check to rely on.
- **Two behaviours changed on purpose.** A corpus file over 256 KiB is now refused by `benchmark:case` and `benchmark:release` as well as the harness (no ceiling was loosened; the commands that had none became as strict as the one that had one), and an existing output file or directory entry is refused unless `--overwrite` is passed. An automation script that assumed either will now exit non-zero.
- **An identical rerun is not an error.** A target that already holds exactly the bytes a command would write is left alone and reported, not refused; only a write that would destroy different bytes is. A script that treated "file exists" as its completion signal must read the message instead.
- **Symlink refusal is unverified on the Windows development host.** It was exercised on Linux on 2026-12-23 and runs in the Linux and macOS CI jobs. `lstatSync`-based rejection of linked corpus entries and manifest files is implemented and tested, but this Windows installation cannot create a symlink (`EPERM` without developer mode), so the test prints its skip reason and runs only on the Linux and macOS CI jobs. Treat "skipped" here as "not demonstrated locally", not as "not needed".
- **Boundaries are ceilings, not resource governance.** The loader bounds file count, per-file and total bytes, and nesting depth before parsing, which stops a hostile corpus from exhausting memory in one read. Since v0.9 two commands cannot write to one output at once (ADR-035). There is still no quota and no protection against a corpus directory an operator points at something enormous: `verify:workflow`, the server, and these commands are single-operator by design.
- **Directory rollback is best-effort against I/O failure, not against power loss.** A staged publish refuses collisions first, so the usual failure is caught before anything is written; if a rename fails mid-batch the batch is rolled back and any file that could not be restored is named in the refusal. An interrupted process killed at the wrong instant can still leave a staged directory or a lock file. The next run reports either and stops. Before v0.9 this text already said so, but the next run in fact overwrote the staged directory.
- **Nothing here has been run against real reviewed material.** The corpora frozen, bound, replayed and verified in this milestone are synthetic fixtures; the receipt contract has never attested a reviewed benchmark run, because no reviewed corpus exists yet.

See [Implementation Status](IMPLEMENTATION_STATUS.md) for the requirement matrix and [Testing](TESTING.md) for what was actually run.

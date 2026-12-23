# Aporia AI Evaluator

**Evidence-first evaluation for claim verification, AI discoverability, answer fidelity, and creator attribution.**

Aporia helps a person or organization document a verifiable accomplishment, publish an accessible record of the work, and measure whether supported AI/search systems discover, describe, and correctly attribute it. It also evaluates cases where AI systems omit an achievement or state that something has not been done when evidence suggests otherwise.

Aporia does **not** promise that any provider will crawl, index, retain, recommend, or cite a page. Provider behavior is outside Aporia's control. Its job is to improve evidence quality and accessibility, test observed outcomes, expose uncertainty, and provide reproducible reports.

## Project status

New here? Start with [Project State and Handoff](docs/PROJECT_STATE_AND_HANDOFF.md).

**Local core v0.1 through v0.8 are merged to `main` (v0.8 at `aa73819` via PR #11), and v0.9 is in draft pull request #12.** Its design decisions were accepted by delegation, not by independent review ([record](docs/agents/DELEGATED_DECISIONS_2026-12-23.md)). The application is a single-operator, loopback-only system with durable SQLite storage, a complete claim-to-report workflow, local HTML analysis, manual AI-answer capture, transparent metrics v4, immutable reports that keep earlier metric versions readable exactly as stored, evidence-linked achievement records with explicit approval and safe local HTML/JSON-LD export, tracked remediation findings whose measured statuses are bound to the specific retest comparison that justified them, an offline benchmark harness whose runs can now be bound to a frozen corpus release and verified afterwards, validated offline backup/restore, and an offline human-review workflow whose artifacts carry real provenance.

The benchmark review workflow is where v0.7 landed, and it changed behaviour rather than adding surface. v0.6 validated a reviewer's rationale and submission timestamp and then discarded both, accepted reviewer names the case never authorised (so `merge` produced a corpus `validate` rejected), let an adjudication settle a disagreement it was not written against, and applied a batch partially with no dry run or recovery. A merged label now keeps its rationale, the reviewer's own timestamp, the packet hash it was bound to and its submission hash; the declared roster is enforced and never widened by the tool; reviewer names are canonicalised so one person cannot be counted twice by respelling them; an adjudication carries a hash of the exact disagreement it settles and a stale one is refused; and a batch is atomic by default, published through a staging directory and a journal, so an interrupted run can be rolled back or completed to the bytes a clean run would have produced. Corpus releases are new: `npm run benchmark:release` freezes case digests into a manifest that contains no timestamp, path or machine identity, verifies a corpus against it, diffs two releases, and reports provenance and completeness gates.

**v0.9 is on a branch, not merged.** It checks crawler policy from a robots.txt and sitemap you paste, records which source a cited page is, takes a record through dispute, decision and appeal, records later looks at a source, shares a report with chosen text withheld, shows comparable runs side by side, searches a project, and tells benchmark reviewers how far they agree and what is left to collect. It adds no network access. Two rules change for new reports: copies of one source count once, and a cited source that nobody can find counts as supporting nothing. See the [v0.9 session report](docs/agents/sessions/2026-12-23-local-core-v0.9.md).

v0.8 made that release mean something at run time, and closed what a probe against the merged v0.7 reproduced. A case id was only checked for length, and every writer built `<id>.json` from it: a case id of `../../../../pwned` validated with zero problems, `normalise` exited zero, left its own `--out` directory empty, and wrote a canonical case file several directories above it. A subdirectory named `nested.json` produced a raw `EISDIR` stack trace on two of the three benchmark commands while the third silently skipped the entry, byte ceilings applied to only that one command, a pre-existing report and a pre-existing manifest were both destroyed without a word, and nothing bound a run to a release — `--release` was an unknown argument. One bounded loader now serves all three commands and refuses symlinks, non-regular entries, oversized files and over-deep documents in stated words before parsing; an id that cannot be a file name is rejected by the validator and by the writer; every artifact publishes atomically and refuses an existing target unless `--overwrite`, naming the digest it would have destroyed. `npm run benchmark -- --release <manifest>` verifies the corpus against the frozen release **before** scoring and writes no report if anything drifted, a blocking gate failed, or the manifest was stale; `--run-record` writes `benchmark-run-record-v1`, a clock-free receipt binding release id, manifest bytes, corpus hash, both report hashes, case count and the applicable case/report/methodology/metrics/evidence-rule versions, plus a source revision only when an operator explicitly supplies one — the harness never runs git and never guesses a commit; and `npm run benchmark:verify` replays the run and names every field that no longer agrees. **`benchmark-report-v2` was deliberately left byte-for-byte unchanged: the binding lives in the receipt, so stored reports stay comparable, and a receipt written on one operating system can be checked on another because the report's canonical content hash does not depend on locale collation.**

**Hashes are integrity checks, not proof of reviewer identity, and readiness is not accuracy: `accuracyClaimable` is `false` in the audit, the report, every manifest and every run record, and will stay so until a genuinely reviewed corpus and real validation exist.**

`npm run verify:workflow` starts the real server against a fresh temporary data directory and works through the whole sequence by submitting the forms the application serves — project and target entity, claim and revisions, propositions, sources and evidence, reviewed conclusions, query sets, runs, captured answers, statement decomposition with quote verification, citation mappings, fidelity and attribution assessments, corrections and voids, finalization, reports and their claim-level figures, the offline benchmark, findings, a retest comparison, exports, then backup, verification, restore and a read-back of everything. It exits zero only when every step passed; a step that could not run is reported as unverified rather than skipped. That run is what exposed four defects the test suite could not see, because the suite composed URLs itself instead of reading the pages: two sets of workspace forms posted to paths that returned 404, a withdrawn citation's reason was stored but never displayed, and the project export omitted the entire remediation backlog.

**Not implemented and intentionally out of scope for this milestone:** provider/LLM/search integrations, API keys, remote URL fetching, crawling, remote publishing or public achievement pages, accounts, multi-tenancy, OAuth, billing, analytics, background jobs, and seeded demo data. Achievement records and approved exports are local files; they are not published. The evaluator has no reviewed benchmark corpus, so no accuracy figure is established or claimed; the harness reports structural readiness only. The application is not production-ready, independently audited, or validated against a provider. See [Known Limitations](docs/KNOWN_LIMITATIONS.md) and [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

The documentation baseline remains the requirements source of truth. Implementation status is tracked in the repository, not inferred from the presence of a specification.

## Quick start

Requirements: Node.js 24 or later and npm. No provider credentials, database server, or build step is required.

```bash
npm ci
npm start
```

Open `http://127.0.0.1:4310`. The app starts with an honest empty state. Data is stored in `./data/aporia.db` unless `APORIA_DATA_DIR` is set.

Optional local configuration:

```bash
cp .env.example .env
npm run dev
```

| Variable | Default | Notes |
|---|---|---|
| `APORIA_HOST` | `127.0.0.1` | Only loopback addresses; remote binding is rejected |
| `APORIA_PORT` | `4310` | Local port |
| `APORIA_DATA_DIR` | `./data` | Contains `aporia.db` and SQLite sidecars |
| `APORIA_OPERATOR` | `local-operator` | Audit-actor label |
| `APORIA_MAX_BODY_BYTES` | `2097152` | Form/request cap |
| `APORIA_MAX_HTML_BYTES` | `1000000` | Pasted/uploaded HTML cap |
| `APORIA_LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |

`node:sqlite` emits an experimental warning in the tested Node release; this is expected. Review the [Local runbook](docs/operations/LOCAL_RUNBOOK.md) for backup and data-control procedures.

## What works

- **Projects and entities:** create and edit a project profile, target person/product/repository/artifact, alternate names, public URLs, explicitly asserted identity status (never described as verified).
- **Claims and propositions:** immutable claim revisions, atomic propositions with scope/time/units/evidence requirements, versioned review status.
- **Sources and evidence:** source descriptors, user-supplied excerpts and locators with SHA-256 digests, supporting and contradictory relationships that coexist, one-way supersession with retained history.
- **Evidence review:** a transparent `evidence-aggregation-v2` rule over human-recorded relationships, plus versioned explicit human proposition assessments and visible disagreement when the two differ.
- **Query sets:** versioned, reviewable, approved/frozen sets and clone-for-retest versions.
- **Manual runs:** declared provider/model/interface/grounding/locale/region conditions; exact prompt snapshots; raw answers entered or imported by JSON; citation metadata with unavailable states; open/finalized/cancelled lifecycle.
- **Assessments:** separate presence, fidelity, citation-support, and attribution assessments with append-only versions and reviewer rationale.
- **Metrics v4:** observation-level mention rate, target-source and any-source citation rates, citation support, claim fidelity, attribution correctness, and observed answer-level coverage by query-intent group, with repeated intents counted once, untested and partially assessed groups visible, explicit numerators/denominators/exclusions, and `null` unknowns. Statement-level rates are counted only for statements the recorded relevance says are making an assertion: a refusal, an abstention, an ambiguity, an unrelated remark, or a voided record never enters a factual denominator, and an omission is never scored as a false assertion. Each excluded statement is named with its reason, and review progress is reported beside the rates so reviewer effort cannot be read as AI performance. No composite score; stored v1, v2 and v3 reports keep rendering their own recorded figures and are never recomputed under newer semantics.
- **Local HTML audits:** paste or upload HTML; inspect title, robots meta, canonical, JSON-LD alignment, headings, author/date signals, links, alt text, and parser issues. No network request, script execution, or crawler is used. Network-dependent checks are reported as unavailable.
- **Reports:** immutable snapshots built from persisted records, with scope, method, coverage, claims/evidence, audits, runs, metric definitions/exclusions, comparisons, remediation suggestions, limitations, and unavailable checks. JSON, metrics CSV, findings CSV, observations CSV, and local audit JSON exports; export actions are audited. An older snapshot is marked superseded and stays readable with the numbers it was written under.
- **Remediation and retesting:** findings with severity, cause, references and an append-only history; retest comparisons recomputed from the two stored finalized runs inside the write transaction, with the chosen focus metric, both metric versions and the comparison rule version persisted beside them; comparability decided by one shared rule; and a measured status accepted only when the cited comparison belongs to that finding and carries that outcome.
- **Achievement records:** project-scoped immutable revisions built from real claims, current claim evidence states, contributor roles and support states, dates, project details, selected sources/excerpts, and unresolved contradictions. Draft previews; explicit current-revision approval bound to the content hash; revision history; approved HTML and schema.org JSON-LD downloads checked against visible content. No publication route.
- **Backup and restore:** `npm run backup` creates a validated, consistent SQLite snapshot and manifest; `npm run restore` validates before replacement, requires explicit overwrite confirmation, creates a safety backup, and rolls back on failure. Backups are local and unencrypted.
- **Data control:** project JSON export (`project-export-v2`, which carries the remediation backlog with its recorded comparisons alongside claims, sources, runs, audits, reports and achievements), typed-name deletion, local audit trail, and no telemetry or provider calls.

## Commands

```bash
npm start              # run the local app
npm run dev            # restart on changes
npm test               # Node test runner, TypeScript sources
npm run typecheck      # tsc --noEmit
npm run lint           # ESLint
npm run format:check   # Prettier check
npm run check:boundaries
npm run check          # all gates in sequence
npm run verify:workflow # drive the whole local workflow against a running server and a fresh temp data dir
npm run benchmark -- --corpus <dir>  # offline benchmark over your own reviewed cases
npm run benchmark -- --corpus <dir> --release <manifest> --run-record <file>  # score only a verified frozen release, and record the run
npm run benchmark:verify -- --record <file> --corpus <dir> --manifest <manifest> --report <report>  # replay the run and check the receipt
npm run benchmark:case -- <subcommand> # author cases; run the review workflow (packet, merge, review, audit, roster, adjudicate)
npm run benchmark:release -- freeze --corpus <dir> --out <file>  # deterministic corpus release manifest
npm run backup -- --data-dir ./data    # validated local backup
npm run restore -- <backup-dir> --data-dir ./data   # stop the server first
```

Every benchmark write refuses an existing output file unless you pass `--overwrite`, and a corpus file over
256 KiB is now refused by all three benchmark commands rather than by the harness alone. Both are deliberate and
recorded in [ADR-028](docs/agents/adrs/ADR-028-release-bound-execution-and-artifact-identities.md).

See [Testing and verification](docs/TESTING.md) for suite coverage, exact local results, and checks that were not run.

## Architecture at a glance

```text
Browser
  -> node:http loopback server (Host/Origin/CSRF/body limits)
  -> app routes and core input validation
  -> SQLite repositories and append-only audit events
  -> evaluator core (pure evidence rule, claim eligibility, metrics v4)
  -> immutable report snapshot and achievement revisions
  -> HTML / JSON / CSV / achievement HTML + JSON-LD exports
  -> offline validated backup/restore
```

- `src/core` contains no I/O, database, HTTP, UI, or commercial imports.
- `src/persistence` owns SQLite, migrations, integrity triggers, and repositories.
- `src/website` parses only supplied HTML with `parse5`; it never fetches.
- `src/reporting` builds and serializes snapshots without reading the database.
- `src/app` owns routing, security middleware, orchestration, and server-rendered HTML.
- Boundaries are enforced by `scripts/check-boundaries.ts` and a unit test.

Read [Local core architecture](docs/technical/LOCAL_CORE_ARCHITECTURE.md) and [Local schema](docs/technical/LOCAL_SCHEMA.md).

## Evidence and metric semantics

The evaluator does not use keyword matching, language models, or arbitrary weights. A human records supporting, contradicting, qualifying, contextual, unaddressed, or unavailable evidence. A documented precedence rule summarizes those relationships. Human assessments are separate and append-only. Reports show rule output, human conclusions, disagreement, rationale, and caveats. Labels such as “Contradiction recorded” and “Recorded as independent” describe reviewer records; they are not independent verification, a credibility score, or proof that a source is trustworthy.

Answer metrics are defined in [Implemented metrics v5](docs/evaluator/IMPLEMENTED_METRICS_V5.md); v1 to v4 remain readable for stored reports. Coverage uses query-intent groups, so repeated prompts for one intent count once and untested groups are visible. Eligibility excludes provider/capture errors, refusals, abstentions, timeouts, blocked access, and voided records. Those states remain visible as coverage and exclusion reasons; they are never negative mentions or negative factual verdicts. There is no composite “AI score.”

## Documentation

- [Project state and handoff](docs/PROJECT_STATE_AND_HANDOFF.md)
- [Documentation index](docs/README.md)
- [Product requirements](docs/product/PRODUCT_REQUIREMENTS.md)
- [Implementation status](docs/IMPLEMENTATION_STATUS.md)
- [System architecture](docs/technical/SYSTEM_ARCHITECTURE.md)
- [Local core architecture](docs/technical/LOCAL_CORE_ARCHITECTURE.md)
- [Local schema](docs/technical/LOCAL_SCHEMA.md)
- [Evaluator methodology](docs/evaluator/EVALUATOR_METHODOLOGY.md)
- [Implemented metrics v5 (current)](docs/evaluator/IMPLEMENTED_METRICS_V5.md), which builds on [v4](docs/evaluator/IMPLEMENTED_METRICS_V4.md)
- Historical metrics: [v3](docs/evaluator/IMPLEMENTED_METRICS_V3.md), [v2](docs/evaluator/IMPLEMENTED_METRICS_V2.md), [v1](docs/evaluator/IMPLEMENTED_METRICS_V1.md)
- [Reporting specification](docs/evaluator/REPORTING_SPECIFICATION.md)
- [Claim and attribution trust model](docs/trust/CLAIM_AND_ATTRIBUTION_TRUST.md)
- [Safety policy](docs/safety/SAFETY_POLICY.md)
- [Security and privacy](docs/security/SECURITY_PRIVACY.md)
- [Testing](docs/TESTING.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Local runbook](docs/operations/LOCAL_RUNBOOK.md)
- [Agent operating protocol](docs/agents/AGENT_OPERATING_PROTOCOL.md)
- [ADR index](docs/agents/ADR_INDEX.md)

## Core product loop

1. **Collect:** accept a URL, claim, goal, identity information, and optional source artifacts.
2. **Decompose:** express the claim as bounded propositions that can be evaluated separately.
3. **Establish evidence:** record source provenance, assess quality, and preserve conflicts and unknowns.
4. **Publish accessibly:** help the owner maintain a canonical, human-readable achievement page and machine-readable metadata on a website they control. *(Local approved export only; publication is not implemented.)*
5. **Test:** run versioned queries through supported provider interfaces and record exact conditions and outputs. *(Manual capture only; no provider interface is implemented.)*
6. **Report:** keep evidence assessment, discoverability observations, AI answer behavior, and creator attribution separate.
7. **Improve and retest:** recommend evidence-led changes and compare later runs without implying causation without evidence.

## Architectural boundary

The evaluator core determines what was tested, how evidence maps to claims, and how measurements are calculated. Provider adapters would translate external systems into normalized observations; none are implemented. The application layer coordinates workflows and persistence. Future commercial features—accounts, plans, billing, subscriptions, sales, or entitlements—must live outside the evaluator core and must not change factual verdicts or metric definitions. See [ADR-007](docs/agents/adrs/ADR-007-separate-evaluator-core-from-commercial-concerns.md) and [ADR-008](docs/agents/adrs/ADR-008-local-first-single-package-typescript.md).

## Working principles

- Evidence before conclusions.
- Claim-level, not blanket, verification.
- Attribution is separate from whether an accomplishment occurred.
- An observed measurement is not a universal probability.
- No claim that all AI systems are supported unless each integration is implemented and tested.
- No false certainty about crawling, indexing, model memory, caching, or citations.
- Reproducibility, privacy, user control, and correction paths are first-class requirements.
- Agent sessions end with a durable report; architectural decisions use sequential ADRs.

## License and governance

No license is declared by this repository, so all rights are reserved. Before publishing implementation code for external reuse, the project owner should choose and add an explicit license. Contributor and agent work must follow [Contributing](docs/governance/CONTRIBUTING.md), [Definition of Done](docs/governance/DEFINITION_OF_DONE.md), and the [agent operating protocol](docs/agents/AGENT_OPERATING_PROTOCOL.md).

**Maturity statement:** this repository now contains a working local core, but it is not production-ready, independently audited, backed by verified provider integrations, or approved for public operation. Do not describe it otherwise unless implementation and verification evidence exists.

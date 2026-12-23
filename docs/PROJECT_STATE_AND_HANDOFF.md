# Project State and Handoff

- Status: Current-state summary, checked against the code and a live run
- Snapshot date: 2026-12-23
- Snapshot commit: `main` is at `aa73819` (local core v0.8). This describes the branch of draft PR #12, which adds local
  core v0.9 and is **not merged**
- Audience: whoever picks this repository up next, human or agent

Read this first, then follow the links. It summarises; it does not govern. If it conflicts with an accepted ADR, the
evaluator methodology, a policy document or the code, those win and this file should be corrected. Refresh the
snapshot lines above whenever a milestone merges.

## 1. What Aporia is

People publish claims about work they did. AI systems then omit the work, describe it wrongly, or credit someone
else. Aporia records what is claimed, what evidence exists, and what an AI system actually answered, then reports four
things separately and never as one score:

| Question | What it asks |
|---|---|
| Evidence support | Do the recorded sources support, contradict, qualify or fail to settle this proposition? |
| Discoverability | Could a system read the page, and did an observed answer mention or cite it? |
| Answer fidelity | Does the observed answer match the evidence? |
| Attribution | Is the right person or organisation credited, in the right role? |

They stay separate because a well-evidenced claim can be absent from AI answers, and an accurate answer can credit the
wrong person. One number would hide that. The same reasoning produces the other standing rules: a refusal is not a
denial, a failed capture is not a negative verdict, and nothing here can make a provider index or cite a page.

## 2. What exists today

A single-operator application that runs on one machine and listens only on loopback. It is Node 24 TypeScript with
no build step, a server-rendered UI, SQLite through `node:sqlite`, and two runtime dependencies (`parse5`, `busboy`).

**People make the judgements; the software records, checks and counts them.** No AI model is called, no website is
fetched, and no answer is captured automatically. An operator pastes in the answer they saw and classifies it.

There are two separate parts:

1. **The application** (`npm start`): project → claim → propositions → sources and evidence → approved query set →
   manual run → captured answers → statement-by-statement review → metrics → immutable report → tracked finding →
   retest. Local HTML audits, achievement records with approval and export, and backup/restore sit beside it.
2. **The offline benchmark tools** (`npm run benchmark*`): for checking the evaluator against human-reviewed cases.
   They work on JSON files and never touch the application database. The path is blinded packets → reviewer
   submissions → merge → adjudication → frozen release → bound run → verifiable receipt.

The second part has never been used on real material. **No reviewed case exists, so no accuracy figure exists.**

## 3. Where things live

| Path | Owns | Lines |
|---|---|---|
| `src/core` | Vocabularies, validation, evidence rule, claim eligibility, metrics, run comparison. Pure functions, no I/O | 6,686 |
| `src/persistence` | SQLite, 15 migrations (38 tables, 130 trigger definitions), repositories, audit events, backup | 8,234 |
| `src/app` | HTTP pipeline, 113 routes, views, orchestration | 16,323 |
| `src/reporting` | Immutable report snapshots, JSON/CSV and achievement exports, redaction | 2,472 |
| `src/website` | Analysis of HTML, robots.txt and sitemaps the operator supplies; never fetches | 2,348 |
| `src/benchmark` | Case contract, review workflow, scoring, releases, run receipts, agreement. Pure | 5,934 |
| `scripts` | Command-line tools; the only disk access for benchmark work | 5,477 |
| `tests` | 157 test files, 1,218 tests | — |
| `apps`, `packages`, `commercial` | READMEs marking intended boundaries. **No code** | — |

`scripts/check-boundaries.ts` enforces the import directions. Good places to start reading:

- `src/core/claimEligibility.ts`: which statements may enter a denominator, and why.
- `src/core/evidence.ts`: the only automatic judgement in the product.
- `src/app/http/app.ts`: the whole request pipeline.
- `src/app/reportingService.ts`: how stored records become a report.
- `src/benchmark/execution.ts`: release binding, receipts and replay.

## 4. Versions in force

| Contract | Current | Also readable |
|---|---|---|
| Metrics | `metrics-v4` | v1–v3 snapshots, rendered as stored and never recomputed |
| Evidence rule | `evidence-aggregation-v1` | `v2` is implemented but is not the default (ADR-025) |
| Report template | `report-template-v5` | v1–v4 |
| Run comparison | `comparison-rule-v2` | v1 |
| Project export | `project-export-v2` | — |
| Benchmark case / report | `benchmark-case-v2` / `benchmark-report-v2` | case v1 |
| Release manifest / run receipt | `benchmark-release-manifest-v1` / `benchmark-run-record-v1` | — |

`package.json`, `/health` and the UI label still say `0.4.0`. That was deliberate while ADR-025 is open, so use the
milestone names, not the version number, to tell what is included.

## 5. How it got here

| Milestone | Merge | Main result |
|---|---|---|
| Foundation | `906f0bf` (PR #1) | Specifications and governance before code |
| v0.1 | `e99e1b9` (PR #2) | Complete claim-to-report workflow |
| v0.2 | `3fb38f4` (PR #4) | Intent-group coverage, achievement records, backup/restore |
| v0.3 | `43ce438` (PR #5) | Statement-level review, findings and retests, benchmark harness |
| v0.4 | `638f0a3` (PR #6) | Corrected denominators, retest provenance, workflow driven through the real UI |
| v0.5 | `6fcfff3` and `d941171` (PRs #7, #8) | Corroboration rule v2 (not default), three-OS CI |
| v0.6 | `2b1ecab` (PR #9) | Blinded offline review workflow |
| v0.7 | `e72e77a` (PR #10) | Review provenance and frozen corpus releases |
| v0.8 | `aa73819` (PR #11) | Runs bound to a release, receipts, hardened file handling |
| v0.9 | not merged (PR #12) | Crawler policy, citation links, disputes, source checks, redacted sharing, runs over time, search, benchmark planning |

[Session reports](agents/sessions/) hold the detail, including each milestone's own mistakes.

## 6. Verified state

Run on 2026-12-23 on the v0.9 branch, Linux x64, Node v24.24.0:

| Check | Result |
|---|---|
| Typecheck, lint, format, module boundaries | pass |
| Unit tests | 770 of 770 pass |
| Integration tests | 448 of 448 pass, none skipped |
| `npm run verify:workflow` | 30 of 30 steps pass |
| Hosted CI | all jobs pass at `fdd2c65` (Linux, macOS, Windows); PR #12 shows later commits |
| Chromium, 39 pages | contrast, narrow screen, keyboard reach and focus: no fault left |

Repository facts at the same date: `main` has **no branch protection and no rulesets**, PR #11 merged with no
recorded review, and no license is declared. The process documents therefore describe conventions, not enforced
controls.

**Merged is not accepted.** ADR-001 to ADR-007 are accepted. ADR-008 to ADR-036, which cover all of the
implementation, are still Proposed.

## 7. Issues found while preparing this document

Issue 1 and the open part of issue 2 need an owner decision.

1. **ADR-025 misstates its own effect.** Its Context and Consequences say `evidence-aggregation-v2` will move some
   propositions from supported to partially supported or insufficient. The code cannot do that: status is derived only
   from which relation types are present, and both versions share that logic. Running both rules over 112,945
   generated combinations of up to three relationships gave zero status differences and 14,262 corroboration-count
   differences. Accepting v2 as built changes the source count, rationale text and notes, not the verdict. A
   proposition supported only by a `RELATED` source still reads `SUPPORTED_WITHIN_SCOPE`, "across 0 distinct
   sources". **The owner should decide which behaviour was intended before accepting it.** The benchmark's
   `ruleStatusDisagreements` list will stay empty for the same reason.
2. **A planned benchmark category was missing; now added.** Fabricated sources and prompt injection are two required
   strata, 18 in all ([ADR-029](agents/adrs/ADR-029-adversarial-benchmark-strata.md)). Still open: **no label means "the
   cited source does not exist"**, so an AI answer that invents citations is not penalised by the citation-support rate.
   Fixing that changes metric semantics and needs a new metrics version.
3. **CI actions were on a retired Node runtime; now updated** to `actions/checkout@v7` and `actions/setup-node@v7`.

## 8. What to do next

**Decisions only the owner can make**

1. ADR-025: status-changing rule, count-only rule, or stay on v1 (issue 1 above).
2. How to score a citation to a source that does not exist (issue 2 above).
3. Accept, amend or reject ADR-008 to ADR-036. ADR-028 also lists three open questions.
4. Whether to protect `main`, choose a license, and set the application version.
5. Whether publication or provider integration is authorised. Both are out of scope until a new ADR says otherwise.

**The work that matters most** is a real reviewed benchmark corpus. The tooling is ready; it needs real cases with
permission to store them and at least two human reviewers. An agent can prepare templates and run the tools. It must
not write the labels, reviewer names or timestamps. Decide item 2 first if fabricated-citation cases are to be scored.

**Engineering that can proceed without a product decision**

- Check the pages with a screen reader, in Safari and Firefox, and on a real phone. Only Chromium was checked.
- Re-read the vendors' crawler pages from time to time. The list in `src/website/crawlers.ts` is dated and goes stale.

## 9. Resuming work

```bash
node --version           # must be 24 or later
npm ci
npm run check            # typecheck, lint, format, boundaries, tests
npm run verify:workflow  # drives the real application end to end
npm start                # http://127.0.0.1:4310
```

Before changing anything, read [AGENTS.md](../AGENTS.md), the [ADR index](agents/ADR_INDEX.md) and the latest session
report. Rules that are easy to break by accident:

- A metric, verdict or eligibility change needs a new version and an ADR. Stored reports are never recomputed.
- Never edit an applied migration; startup compares checksums and will refuse. Add a new one.
- `benchmark-report-v2` is byte-frozen and pinned by a test.
- A new route needs a row in the [route map](technical/HTTP_ROUTE_MAP.md); a test compares both directions.
- Changing a form, route or lifecycle rule calls for `npm run verify:workflow`, which has caught defects the test
  suite missed.
- End the session with a report in `docs/agents/sessions/`.

| For | Read |
|---|---|
| Capability-by-capability evidence | [Implementation Status](IMPLEMENTATION_STATUS.md) |
| What it cannot do | [Known Limitations](KNOWN_LIMITATIONS.md) |
| How it is built | [Local Core Architecture](technical/LOCAL_CORE_ARCHITECTURE.md), [Local Schema](technical/LOCAL_SCHEMA.md) |
| What the numbers mean | [Implemented Metrics v4](evaluator/IMPLEMENTED_METRICS_V4.md) |
| Operating it | [Local Runbook](operations/LOCAL_RUNBOOK.md) |
| Direction | [Implementation Roadmap](product/IMPLEMENTATION_ROADMAP.md) |

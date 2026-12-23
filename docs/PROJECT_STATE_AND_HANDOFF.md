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
| `src/core` | Vocabularies, validation, evidence rule, claim eligibility, metrics, run comparison. Pure functions, no I/O | 6,705 |
| `src/persistence` | SQLite, 16 migrations (38 tables, 130 triggers), repositories, audit events, backup | 8,255 |
| `src/app` | HTTP pipeline, 113 routes, views, orchestration | 16,354 |
| `src/reporting` | Immutable report snapshots, JSON/CSV and achievement exports, redaction | 2,471 |
| `src/website` | Analysis of HTML, robots.txt and sitemaps the operator supplies; never fetches | 2,348 |
| `src/benchmark` | Case contract, review workflow, scoring, releases, run receipts, agreement. Pure | 5,943 |
| `scripts` | Command-line tools; the only disk access for benchmark work | 5,479 |
| `tests` | 159 test files, 1,227 tests | — |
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
| Metrics | `metrics-v5` | v1–v4 snapshots, rendered as stored and never recomputed |
| Evidence rule | `evidence-aggregation-v2` | `v1`, for what earlier reports stored |
| Report template | `report-template-v5` | v1–v4 |
| Run comparison | `comparison-rule-v2` | v1 |
| Project export | `project-export-v2` | — |
| Benchmark case / report | `benchmark-case-v2` / `benchmark-report-v2` | case v1 |
| Release manifest / run receipt | `benchmark-release-manifest-v1` / `benchmark-run-record-v1` | — |

`package.json`, `/health` and the page header say `0.9.0`. That is a version number, not a release.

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
| v0.9 | not merged (PR #12) | Crawler policy, citation links, disputes, source checks, redacted sharing, runs over time, search, benchmark planning, two rule changes |

[Session reports](agents/sessions/) hold the detail, including each milestone's own mistakes.

## 6. Verified state

Run on 2026-12-23 on the v0.9 branch, Linux x64, Node v24.24.0:

| Check | Result |
|---|---|
| Typecheck, lint, format, module boundaries | pass |
| Unit tests | 776 of 776 pass |
| Integration tests | 451 of 451 pass, none skipped |
| `npm run verify:workflow` | 30 of 30 steps pass |
| Hosted CI | all jobs pass at `fdd2c65` (Linux, macOS, Windows); PR #12 shows later commits |
| Chromium, 39 pages | contrast, narrow screen, keyboard reach and focus: no fault left |

Repository facts at the same date: `main` has **no branch protection and no rulesets**, PR #11 merged with no
recorded review, and no license is declared. The process documents therefore describe conventions, not enforced
controls.

**Merged is not accepted.** ADR-001 to ADR-007 were accepted at the start. ADR-008 to ADR-038 were accepted on
2026-12-23 by the agent, on the owner's instruction to decide; ADR-025 only in part. That is a delegated decision, not an
independent review. See [Delegated decisions](agents/DELEGATED_DECISIONS_2026-12-23.md).

## 7. Issues found, and how they ended

1. **ADR-025 misstated its own effect.** It said verdicts would drop; the code changes only the source count. Accepted
   without that claim, and now in force.
2. **An answer that invented its citations was not penalised.** Decided in
   [ADR-037](agents/adrs/ADR-037-cited-source-not-found.md): a cited source that a reviewer looked for and did not find
   counts as supporting nothing.
3. **The benchmark refused most labels its own rubric teaches.** Fixed in
   [ADR-038](agents/adrs/ADR-038-benchmark-uses-statement-labels.md), before any real reviewer met it.
4. **CI actions ran on a retired Node runtime.** Updated.

## 8. What to do next

**Left to the owner**

1. Review and merge pull request #12.
2. Protect `main`: require a pull request and the six checks. There is no protection today.
3. Choose a license, if others should be allowed to use the code. There is none today, so all rights are reserved.
4. Authorise publishing or an AI provider, if wanted. Neither is approved.

**The work that matters most** is a real reviewed benchmark corpus. The tooling is ready; it needs real cases with
permission to store them and at least two human reviewers. An agent can prepare templates and run the tools. It must
not write the labels, reviewer names or timestamps.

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
| What the numbers mean | [Implemented Metrics v5](evaluator/IMPLEMENTED_METRICS_V5.md) |
| Operating it | [Local Runbook](operations/LOCAL_RUNBOOK.md) |
| Direction | [Implementation Roadmap](product/IMPLEMENTATION_ROADMAP.md) |

# Local HTTP Route Map (v0.4)

- Status: Implemented
- Date: 2026-11-02
- Server: loopback-only `node:http`; no separate public API
- Authentication: none; local single-operator only
- CSRF: every POST requires a synchronizer token in `_csrf`; GETs do not mutate state

All project routes are scoped by `projectId` and resolve records only within that project. A valid project ID from another local project returns not found rather than leaking data across the scope.

## Pages and actions

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Project list / empty state |
| GET | `/health` | Local health and mode JSON |
| GET | `/assets/app.css` | Local stylesheet (no traversal; cacheable) |
| GET | `/favicon.ico` | Empty favicon response |
| GET | `/projects/new` | Create-project form |
| POST | `/projects` | Create project and optional target entity |
| GET | `/projects/:projectId` | Project overview, counts, recent activity |
| GET | `/projects/:projectId/edit` | Edit project profile form |
| POST | `/projects/:projectId/edit` | Update project name, description, site URL |
| GET | `/projects/:projectId/entities` | Entity list and add form |
| POST | `/projects/:projectId/entities` | Add entity |
| GET | `/projects/:projectId/entities/:entityId/edit` | Edit entity form |
| POST | `/projects/:projectId/entities/:entityId` | Update entity |
| POST | `/projects/:projectId/entities/:entityId/target` | Set project target entity |
| GET | `/projects/:projectId/activity` | Append-only audit events (most recent 100) |
| GET | `/projects/:projectId/export.json` | Project JSON export; audits the export |
| GET | `/projects/:projectId/delete` | Typed-name deletion confirmation |
| POST | `/projects/:projectId/delete` | Delete project and cascaded records |
| GET | `/projects/:projectId/claims` | Claim list |
| GET | `/projects/:projectId/claims/new` | Claim entry form |
| POST | `/projects/:projectId/claims` | Create claim and immutable revision 1 |
| GET | `/projects/:projectId/claims/:claimId` | Claim revision, propositions, evidence, assessments |
| POST | `/projects/:projectId/claims/:claimId/propositions` | Add proposition to the current revision |
| POST | `/projects/:projectId/claims/:claimId/revisions` | Create a new immutable revision and reset status |
| POST | `/projects/:projectId/claims/:claimId/status` | Validated claim transition/dispute |
| POST | `/projects/:projectId/claims/:claimId/propositions/:propositionId/evidence` | Add evidence and relationship |
| POST | `/projects/:projectId/claims/:claimId/propositions/:propositionId/assessments` | Add human proposition assessment |
| POST | `/projects/:projectId/claims/:claimId/propositions/:propositionId/relationships/:relationshipId/supersede` | Supersede relationship with history |
| GET | `/projects/:projectId/sources` | Source list; `?review=due` and `?days=` show those not looked at lately |
| GET | `/projects/:projectId/sources/new` | Source entry form |
| POST | `/projects/:projectId/sources` | Create source |
| GET | `/projects/:projectId/sources/:sourceId` | One source: as recorded, later checks, the claims resting on it, disputes |
| POST | `/projects/:projectId/sources/:sourceId/checks` | Record another look at a source; changes no evidence |
| GET | `/projects/:projectId/query-sets` | Query-set list |
| GET | `/projects/:projectId/query-sets/new` | Draft query-set form |
| POST | `/projects/:projectId/query-sets` | Create draft query set |
| GET | `/projects/:projectId/query-sets/:setId` | Query set, queries, approval/clone controls |
| POST | `/projects/:projectId/query-sets/:setId/queries` | Add draft query |
| POST | `/projects/:projectId/query-sets/:setId/queries/:queryId/delete` | Remove draft query |
| POST | `/projects/:projectId/query-sets/:setId/approve` | Approve and freeze query set |
| POST | `/projects/:projectId/query-sets/:setId/clone` | Clone approved set into a new draft version |
| GET | `/projects/:projectId/runs` | Manual run list |
| GET | `/projects/:projectId/runs/new` | Create run form; `?from=` fills in an earlier run’s conditions |
| GET | `/projects/:projectId/runs/:runId/capture-template.json` | Import file with a blank row for each unanswered question |
| POST | `/projects/:projectId/runs` | Create open run from approved set |
| GET | `/projects/:projectId/runs/:runId` | Run conditions, metrics preview, observations, controls |
| POST | `/projects/:projectId/runs/:runId/observations` | Add manual observation |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/citations` | Add citation |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/void` | Void observation with reason |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/citations/:citationId/void` | Void citation with reason |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/assessments` | Add observation assessment |
| GET | `/projects/:projectId/runs/:runId/observations/:observationId/claims` | Statement workspace: captured answer, recorded statements, links, mappings, assessments, review history, and label meanings |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/claims` | Record a statement; a quote that cannot be located in the answer is refused with 422 and the submitted text preserved |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/claims/:claimId/revise` | Correct a statement as a new revision; the earlier revision and its assessments are retained |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/claims/:claimId/void` | Void a statement with a reason; it leaves the metrics and stays readable |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/claims/:claimId/propositions` | Link a statement to a target proposition with a relation and rationale |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/claims/propositions/:linkId/supersede` | Record a corrected proposition relationship; the earlier link is retained |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/claims/:claimId/citations` | Map a citation from the same answer to a statement with a support assessment |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/claims/citations/:linkId/supersede` | Record a corrected citation support assessment |
| POST | `/projects/:projectId/runs/:runId/observations/:observationId/claims/:claimId/assessments` | Record a statement fidelity or attribution assessment as a new version |
| POST | `/projects/:projectId/runs/:runId/finalize` | Finalize run |
| POST | `/projects/:projectId/runs/:runId/cancel` | Cancel run with reason |
| POST | `/projects/:projectId/runs/:runId/import` | Atomic JSON observation import |
| GET | `/projects/:projectId/search` | Words in the project’s current records, grouped by kind; `?q=` |
| GET | `/projects/:projectId/trends` | Finalized runs that satisfy the comparability rule, side by side, and why the others are not comparable |
| GET | `/projects/:projectId/citations` | Cited pages grouped by address, with link state and counts per site; `?show=unlinked` filters |
| GET | `/projects/:projectId/citations/:citationId` | Every citation of that page, source suggestions, link and withdraw forms |
| POST | `/projects/:projectId/citations/:citationId/link` | Link every unlinked citation of that page to one source |
| POST | `/projects/:projectId/citations/:citationId/links/:linkId/withdraw` | Withdraw a link with a reason; the record is retained |
| GET | `/projects/:projectId/findings` | Tracked findings with a status filter and per-project numbering |
| GET | `/projects/:projectId/findings/new` | Raise-a-finding form; optional query parameters prefill a pointer and a report-suggestion handoff |
| POST | `/projects/:projectId/findings` | Create a finding open; a half-filled pointer is refused rather than dropped |
| GET | `/projects/:projectId/findings/:findingId` | Narrative, severity and cause with rationales, pointers by target wording, offered statuses, history, comparisons; `?referenceType=` reveals a target list |
| POST | `/projects/:projectId/findings/:findingId/transition` | Append a status change; a measured status without a supporting stored comparison returns 422 naming what would unlock it |
| POST | `/projects/:projectId/findings/:findingId/details` | Amend severity, cause, owner or action with a required note; the history entry is written first |
| POST | `/projects/:projectId/findings/:findingId/references` | Link one typed pointer, validated to the finding's own project |
| POST | `/projects/:projectId/findings/:findingId/references/:referenceId/remove` | Remove a pointer with an audit event; the finding body is unchanged |
| GET | `/projects/:projectId/findings/:findingId/retest` | Run-pair and focus-metric picker, then a preview with comparability reasons, per-metric rows, polarity, and the causal boundary. Writes nothing |
| POST | `/projects/:projectId/findings/:findingId/retest/record` | Recompute the comparison from stored runs and record it; refused unless the finding is awaiting a retest |
| GET | `/projects/:projectId/audits` | Local HTML audit list |
| GET | `/projects/:projectId/audits/new` | Paste/upload HTML form |
| POST | `/projects/:projectId/audits` | Parse and store local audit |
| GET | `/projects/:projectId/audits/:auditId` | Audit findings, unavailable checks, metadata |
| GET | `/projects/:projectId/audits/:auditId/export.json` | Audit JSON export; audits the export |
| GET | `/projects/:projectId/crawler-policy` | Crawler-policy check list |
| GET | `/projects/:projectId/crawler-policy/new` | Paste robots.txt and sitemap text; nothing is fetched |
| POST | `/projects/:projectId/crawler-policy` | Analyse and store the supplied text; 422 preserves it |
| GET | `/projects/:projectId/crawler-policy/:policyId` | Findings, per-crawler decisions with the deciding line, checks not performed |
| GET | `/projects/:projectId/crawler-policy/:policyId/export.json` | Check JSON export; audits the export |
| GET | `/projects/:projectId/disputes` | Challenges to records and their status |
| GET | `/projects/:projectId/disputes/new` | Dispute form; `?subjectType=&subjectId=` name the record, 404 when it is not in the project |
| POST | `/projects/:projectId/disputes` | Record a challenge; the challenged record is unchanged |
| GET | `/projects/:projectId/disputes/:disputeId` | The challenge, the record as it read then, and every step since |
| POST | `/projects/:projectId/disputes/:disputeId/events` | Record a review step, decision, withdrawal or appeal; 409 for an invalid step |
| GET | `/projects/:projectId/reports` | Report list and generation form |
| POST | `/projects/:projectId/reports` | Generate immutable project snapshot |
| GET | `/projects/:projectId/reports/:reportId` | Readable snapshot report |
| GET | `/projects/:projectId/reports/:reportId/export.json` | Snapshot JSON export; audits the export |
| GET | `/projects/:projectId/reports/:reportId/metrics.csv` | Metrics CSV; audits the export |
| GET | `/projects/:projectId/reports/:reportId/findings.csv` | Findings CSV; audits the export |
| GET | `/projects/:projectId/reports/:reportId/observations.csv` | Observation evidence CSV; audits the export |
| GET | `/projects/:projectId/reports/:reportId/share` | Choose what to withhold from a shared copy; everything is selected at first |
| POST | `/projects/:projectId/reports/:reportId/share` | Preview, or download as one HTML or JSON file; a download is audited, the blanked words are not recorded |
| GET | `/projects/:projectId/achievements` | Achievement record list and draft/approval state |
| GET | `/projects/:projectId/achievements/new` | Create-achievement form from project claims and evidence |
| POST | `/projects/:projectId/achievements` | Create a draft achievement with revision 1 |
| GET | `/projects/:projectId/achievements/:achievementId` | Current revision preview, claims, contributors, evidence, contradictions, approval and history |
| GET | `/projects/:projectId/achievements/:achievementId/revisions/new` | New-revision form prefilled from the current revision |
| POST | `/projects/:projectId/achievements/:achievementId/revisions` | Create a new immutable revision; approval does not carry forward |
| GET | `/projects/:projectId/achievements/:achievementId/revisions/:revisionId` | Historical revision preview |
| POST | `/projects/:projectId/achievements/:achievementId/approve` | Approve the current revision with a note and exact title; audits the approval |
| GET | `/projects/:projectId/achievements/:achievementId/export.html` | Approved current revision HTML; audits the export; 409 when unapproved |
| GET | `/projects/:projectId/achievements/:achievementId/export.jsonld` | Approved current revision JSON-LD; audits the export; 409 when unapproved |

## Response and failure behavior

- POST success returns 303 to a project-scoped page with a notice; re-submitting the same form is not a supported idempotency mechanism.
- Validation failure returns 422 with escaped field errors and preserved values (except file inputs).
- Missing scoped records return 404; invalid state changes return 409; forbidden host/origin/CSRF returns 403; oversized bodies return 413; unsupported content types return 415.
- HTML responses receive CSP, `nosniff`, frame denial, no-referrer, permissions restrictions, and no-store. JSON/CSV downloads also receive no-store and an attachment filename.
- Achievement approval failures return 422 with preserved values; an unapproved or non-current export returns 409; downloads are attachments and are audited only after generation succeeds.
- Internal errors return a generic page with a request ID; no stack trace is shown.

- A `GET /projects/:projectId/findings/:findingId/retest` preview is reached with a plain get form (earlier run, later run, one focus metric); the only write is `POST /projects/:projectId/findings/:findingId/retest/record`, which carries just those three identifiers and recomputes the comparison from the stored runs inside its transaction. The record form's hidden fields are what a browser submits; nothing derived — outcome, comparability, reasons or deltas — travels through a caller-supplied object.

## What a rendered form must post to

A page's `<form action>` is part of this contract, not an implementation detail: an action that names no registered route is a feature an operator cannot use, and it returns 404 rather than failing loudly. `tests/integration/form-actions.test.ts` walks the reachable pages, checks every rendered action against the table above, and then submits the statement workspace's link, mapping, assessment, revise, void and both supersede forms through the actions the page rendered. v0.4 found five of those actions carrying an extra copy of the statement id and the two correction actions carrying one they should not have had — all six returned 404 while the suite stayed green, because the older tests composed their own URLs from repository identifiers instead of reading the page.

## Absent routes

There are no provider-call, remote-fetch, publication, OAuth, billing, analytics, public-sharing, or HTTP backup/restore endpoints. See [Known Limitations](../KNOWN_LIMITATIONS.md).

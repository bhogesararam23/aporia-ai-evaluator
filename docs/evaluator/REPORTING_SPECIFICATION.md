# Evaluation Reporting Specification

## Report purpose

A report must allow a reader to understand what was tested, what was observed, what evidence supports the
finding, and what cannot be concluded. It must not imply comprehensive coverage when only a sample was
tested.

## What local core renders (v0.4, extended in v0.9)

A report is an immutable snapshot built from persisted records at generation time: scope and
authorization basis, method, the metric version that produced every figure, evidence-rule version,
template version, per-metric numerator, denominator, exclusions and null states, claims with their
recorded evidence and any rule/human disagreement, local HTML audits, finalized runs, the statement-level
block with its eligibility exclusions named, review progress counted apart from every rate, tracked
findings with their history and recorded comparisons, remediation suggestions, limitations, and the checks
that were unavailable rather than passed. The current template is `report-template-v5`; `report-template-v1`
to `v4` and `metrics-v1` to `v3` snapshots render exactly the figures they were written with and are never
recalculated under newer semantics, and an absent block is shown as "not recorded", never as zero. A newer
report marks an older one superseded by reference; it does not rewrite it. Findings, statement narratives
and comparison reasons are included, so a report or export may carry an operator's written account of a
wrong statement about a real person, and sharing it remains the operator's judgement.

Since v0.9 (`report-template-v5`) a report also carries the disputes, the crawler-policy checks and the cited pages that
existed when it was generated. Earlier snapshots say that they did not record them. A copy can be made with chosen kinds
of text withheld ([ADR-033](../agents/adrs/ADR-033-report-redaction.md)): it marks each gap, lists what was withheld, and
leaves every figure in place. The stored report never changes.

## Required sections

1. **Scope:** subject/site, evaluation date, objectives, exclusions, and authorization basis.
2. **Method:** query-set version, scoring/methodology version, providers/models tested, locale/region, run configuration, and sample size where available.
3. **Coverage:** attempted, completed, failed, skipped, and unavailable checks; explain missing coverage.
4. **Findings:** stable finding ID, query/intent, observed answer or behavior, source/citation references, classification, and limitations.
5. **Metrics:** definition, numerator/denominator, sample size, aggregation, missing-data policy, and uncertainty where meaningful.
6. **Remediation:** evidence-linked action, priority rationale, owner/status if known, and retest plan.
7. **Change over time:** comparable-run deltas, changed conditions, regressions, and inability to compare.
8. **Limitations:** sample bias, provider variability, stale/inaccessible sources, nondeterminism, and untested systems.

## Metric separation

Keep website accessibility/discoverability, external corroboration, answer presence, factual fidelity, citation support, attribution, and provider coverage separate. Any composite score must publish its formula, weights, missing-data behavior, version, and sensitivity/limitations. Do not let a composite hide a critical error.

## Language requirements

Use “observed in this run/sample” rather than universal claims. Distinguish no result from a negative factual finding. Never promise search indexing, model memory, recommendations, or citations. Include source timestamps and links where legally and technically appropriate; redact secrets and unnecessary personal data.

## Reproducibility

Every saved report should reference immutable run metadata, source/query versions, and the scoring version. Corrections create a new version or audit event; they do not silently rewrite historical evidence.

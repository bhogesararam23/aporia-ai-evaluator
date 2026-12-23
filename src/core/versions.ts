export const METHODOLOGY_VERSION = 'methodology-2026-10-28';
/** Counted every recorded source once. Kept to read and re-derive what earlier reports stored. */
export const EVIDENCE_RULE_VERSION_V1 = 'evidence-aggregation-v1';
/**
 * Counts underlying sources (ADR-025): records sharing one address count once, and a source the reviewer marked
 * `RELATED` adds nothing. Verdict labels are the same under both versions; only the count and its wording differ.
 */
export const EVIDENCE_RULE_VERSION_V2 = 'evidence-aggregation-v2';
/** The rule new reports use. */
export const EVIDENCE_RULE_VERSION = EVIDENCE_RULE_VERSION_V2;
/** Every evidence rule version this build can compute. A stored snapshot is never recomputed. */
export const KNOWN_EVIDENCE_RULE_VERSIONS = [
  EVIDENCE_RULE_VERSION_V1,
  EVIDENCE_RULE_VERSION_V2,
] as const;
/** Adds the citation label `SOURCE_NOT_FOUND`, counted as a citation that supports nothing (ADR-037). */
export const METRICS_VERSION = 'metrics-v5';
/** Historical versions retained for interpreting stored report snapshots (ADR-019, ADR-023). */
export const METRICS_VERSION_V1 = 'metrics-v1';
export const METRICS_VERSION_V2 = 'metrics-v2';
export const METRICS_VERSION_V3 = 'metrics-v3';
export const METRICS_VERSION_V4 = 'metrics-v4';
/**
 * Every metrics version this build knows how to render. A stored snapshot is never recomputed.
 *
 * `metrics-v4` changed which statements are eligible for a factual denominator, so a v3 snapshot's
 * figures are read as stored rather than recalculated: recalculating them under the new rule would
 * silently rewrite what a previous report claimed.
 */
export const KNOWN_METRICS_VERSIONS = [
  METRICS_VERSION_V1,
  METRICS_VERSION_V2,
  METRICS_VERSION_V3,
  METRICS_VERSION_V4,
  METRICS_VERSION,
] as const;
/** Versions from `metrics-v3` onward carry a statement-level block at all. */
export const CLAIM_LEVEL_METRICS_VERSIONS = [
  METRICS_VERSION_V3,
  METRICS_VERSION_V4,
  METRICS_VERSION,
] as const;
export const DECOMPOSITION_VERSION = 'manual-decomposition-v1';
export const OBSERVATION_SCHEMA_VERSION = 'manual-observation-v1';

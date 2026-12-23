# Implemented Metrics: `metrics-v5`

- Status: Current. Introduced by [ADR-037](../agents/adrs/ADR-037-cited-source-not-found.md)
- Date: 2026-12-23
- Everything not named here is as described in [Implemented Metrics v4](IMPLEMENTED_METRICS_V4.md).

## What changed

`answer_statement_citation_support_rate` has one more definitive label, `SOURCE_NOT_FOUND`: a reviewer looked for the
cited source and found no sign of it.

| | `metrics-v4` | `metrics-v5` |
|---|---|---|
| Denominator | supports, partly supports, supports with conditions, does not support | the same, plus source not found |
| Numerator | supports | supports |
| Excluded | unclear, no content captured, not assessable, voided, statement asserts nothing | the same |

**Example.** An answer makes four statements with one citation each. One supports its statement, one does not, one points
to a paper nobody can find, and one is behind a login. The rate is 1 of 3. Under `metrics-v4` the missing paper had no
label of its own and left the denominator, which gave 1 of 2.

## What it does not say

- "Not found" is what a search showed. It is not proof that a source does not exist, and the search is recorded.
- A blocked, moved or unreadable page is never "not found".
- No other rate reads the label. A true statement can carry an invented citation, and its fidelity is judged separately.

## Reading older reports

A stored report keeps the version and figures it was written with. The two versions give the same figures wherever the
new label is not used.

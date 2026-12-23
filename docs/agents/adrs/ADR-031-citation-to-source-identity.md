# ADR-031: Record Which Source a Cited Page Is

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner (implementation delegated; review pending)
- Related: ADR-002, ADR-019, ADR-023, ADR-025

## Context and problem

Answers cite addresses, and the project records sources, but nothing connected the two. An operator could not see that
six citations were one page, or that the page was a source they had already read.

## Decision

1. **A link says "this cited page is that source" and nothing more.** Whether the page supports the answer stays in
   `answer_claim_citations`.
2. **Addresses are compared with the rule ADR-025 defines**, and `http` and `https` are treated as one document for
   suggestions only. The evidence count keeps the stricter rule.
3. **A match is a suggestion.** A person makes the link. Claiming a matching address is checked; any other basis needs a
   written reason.
4. **A citation has one active link.** Changing it means withdrawing the first with a reason. Both stay readable.
5. **Links change no metric**, and may be made after a run is finalized, because the captured answer is not altered.
6. **Counts per site are descriptive.** The page says that being cited often does not make a site reliable.

## Alternatives considered

- **Link automatically on an exact match.** Rejected: one address can serve different editions over time.
- **A `source_id` column on `citations`.** Rejected: citations are immutable once captured, and a column keeps no history.
- **Use links to compute a source-quality score.** Rejected by ADR-003.

## Consequences and trade-offs

- Linking is manual work. It is done once per page, for every citation of it.
- A cited page that does not exist still has no label of its own. That question stays open in ADR-029.

## Security, privacy, safety and evaluator-validity implications

No address is opened by Aporia. Links shown on the page carry `rel="noopener noreferrer"` like all external links.

## Implementation, migration and validation

`src/core/citationSources.ts`, `src/persistence/repositories/citationSources.ts`, `src/app/routes/citations.ts`,
migration 013. Tests: `tests/unit/citation-sources.test.ts`,
`tests/integration/repositories-citation-sources.test.ts`, `citation-source-workflows.test.ts`.

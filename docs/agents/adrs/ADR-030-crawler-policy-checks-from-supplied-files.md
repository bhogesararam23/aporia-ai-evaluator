# ADR-030: Check Crawler Policy From Supplied robots.txt and Sitemap Text

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner (implementation delegated; review pending)
- Related: ADR-004, ADR-005, ADR-010

## Context and problem

[Website Discoverability](../../technical/WEBSITE_DISCOVERABILITY.md) lists robots.txt, crawler access and sitemaps as
things to audit, and the HTML audit reports all three as unavailable because Aporia fetches nothing. An operator can
paste these files, though, and a blocked search crawler is one of the few discoverability problems with a clear cause.

## Decision

1. **The operator pastes the files.** Nothing is fetched. Every page of the feature says so.
2. **Rules follow RFC 9309**: the most specific matching group, then the longest matching rule, `Allow` on a tie, and
   only the first 500 KiB. Each decision shows the rule and line that made it.
3. **The crawler list is dated and cited.** 19 tokens, each taken from a page of its own vendor read on 2026-12-23, with
   the address kept beside it. A crawler whose vendor page could not be read is left out. Bing is absent for that reason.
4. **Purposes are kept apart**: search, model training, user-requested and open dataset. Blocking training is a
   legitimate choice and is never reported as a problem.
5. **"Allowed" is not "crawled".** No result says or implies that a page was visited, indexed or cited.
6. **The supplied text and the result are stored together and never change** (`site_policy_audits`, migration 012). The
   result is not recomputed when the crawler list changes; its version is recorded.

## Alternatives considered

- **Fetch the files.** Rejected here: it needs egress controls, request limits and its own ADR.
- **A generic list of AI crawlers from the web.** Rejected: such lists mix undocumented and retired tokens.
- **Extend the HTML audit.** Rejected: one check is about a page and the other about a site, and their inputs differ.

## Consequences and trade-offs

- The pasted text can differ from what the site serves. The operator is told this.
- The crawler list goes stale. The date is shown on each result, and refreshing it means reading the vendor pages again
  and changing `CRAWLER_CATALOGUE_VERSION`.
- Some vendors say a user-requested fetcher may ignore robots.txt. That caveat is shown beside the decision.

## Security, privacy, safety and evaluator-validity implications

The text is untrusted. The XML reader refuses any DOCTYPE, so there is no entity to fetch or expand, and it is bounded in
depth and linear in size. robots.txt can name private paths, so a check is as sensitive as the site it describes.
Checks feed no metric.

## Implementation, migration and validation

`src/website/robots.ts`, `crawlers.ts`, `sitemap.ts`, `xml.ts`, `sitePolicy.ts`; `src/app/routes/sitePolicy.ts`;
migration 012. Tests: `tests/unit/website-robots.test.ts`, `website-crawlers.test.ts`, `website-sitemap.test.ts`,
`website-site-policy.test.ts`, `tests/integration/repositories-site-policy-audits.test.ts`,
`site-policy-workflows.test.ts`.

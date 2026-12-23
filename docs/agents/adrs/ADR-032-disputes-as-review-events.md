# ADR-032: Record Disputes as Review Events Beside the Record

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner (implementation delegated; review pending)
- Related: ADR-006, ADR-016, ADR-021

## Context and problem

[Claim and Attribution Trust](../../trust/CLAIM_AND_ATTRIBUTION_TRUST.md) §9 and §10 require a correction and appeal
path. The only support was a claim status called "Disputed" with a reason in the audit log. Nothing recorded what was
challenged, by whom, how it was decided, or on what evidence, and no other kind of record could be challenged at all.

## Decision

1. **Claims, achievements, sources, runs, findings and reports can be disputed.**
2. **Raising a dispute changes nothing else.** The dispute keeps the exact statement challenged and how the record read
   at that moment. A claim's own status is still set by a person.
3. **Status is the latest event in an append-only history**: received, under review, then upheld, partly upheld or not
   upheld. A decision needs a review first. Any closed dispute can be reopened as an appeal.
4. **A decision needs the evidence considered and a conflict-of-interest statement.** With one operator, the reviewer is
   often the author; the record says so rather than hiding it.
5. **"Not upheld" is not proof that the record is right**, and the page says that.
6. **An achievement cannot be approved or exported while a challenge to it, or to a claim its current revision states,
   is undecided.** Exporting it would present contested content as settled.
7. **The person raising it is a category, not a name.** The form asks for no contact details.
8. **Reports carry the disputes that existed when they were generated** (`report-template-v5`). No figure changes.

## Alternatives considered

- **Edit the disputed record in place.** Rejected: §9 asks that the prior state be kept.
- **Set a claim to "Disputed" automatically.** Rejected: it would let the latest complaint change a verdict's label
  before anyone read it.
- **Block report generation too.** Rejected: a report describes the project as it is. It shows the dispute instead.

## Consequences and trade-offs

- A trivial dispute blocks an achievement export until it is decided or withdrawn. That is acceptable with one operator
  and must be revisited before anyone else can raise one.
- Upholding a dispute corrects nothing by itself, and files already exported are not recalled. The page says both.
- This is not a public complaint route. Local core has no public pages; publishing would need one.

## Security, privacy, safety and evaluator-validity implications

Dispute text can describe real people. It is included in project exports and, in part, in reports. The transition rules
are enforced by database triggers as well as by the code.

## Implementation, migration and validation

`src/core/disputes.ts`, `src/persistence/repositories/disputes.ts`, `src/app/routes/disputes.ts`,
`src/app/views/disputes.ts`, migration 014. Tests: `tests/unit/disputes.test.ts`,
`tests/integration/repositories-disputes.test.ts`, `dispute-workflows.test.ts`, `tests/unit/report-compatibility.test.ts`.

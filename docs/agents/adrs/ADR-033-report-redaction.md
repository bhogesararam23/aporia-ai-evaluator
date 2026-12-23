# ADR-033: Share a Report by Withholding, and Always Say What Was Withheld

- Status: Accepted, 2026-12-23, by the agent under the owner's delegation. See
  [Delegated decisions](../DELEGATED_DECISIONS_2026-12-23.md).
- Date: 2026-12-23
- Decision owners: Project owner (implementation delegated; review pending)
- Related: ADR-006, ADR-012, ADR-016

## Context and problem

A stored report holds captured answers, excerpts, reviewer names and operator notes. The only way to give one to
somebody was to send all of it, or to edit the file by hand, which leaves no trace that anything is missing.

## Decision

1. **The stored report never changes.** Redaction produces a second document at the moment of sharing.
2. **Every piece of text is classified by its position in the snapshot**: people, answers, evidence, addresses, notes,
   website text, findings, disputes. The operator chooses categories; all are chosen to begin with.
3. **Text in an unknown position is withheld.** A field added later cannot leak because somebody forgot to list it.
4. **Withheld text leaves a visible marker, and the document lists what kind of text was withheld and how often.**
5. **No figure is ever withheld or changed.** A reader must not be able to receive a report whose bad figures are
   missing without the operator editing the file.
6. **The operator can add words to withhold everywhere**, for names inside text that is otherwise kept.
7. **The audit log records the categories and the number of words, never the words.** They are likely to be the private
   part.
8. **The operator sees the result before downloading it.**

## Alternatives considered

- **Detect personal data automatically.** Rejected: it misses names and gives false confidence. Aporia says that the
  operator has to read the result.
- **Store each redacted version.** Rejected: it would be one more copy of the sensitive material's shape, and the
  original and the choices already reproduce it.
- **List what to withhold, and keep the rest.** Rejected: a forgotten field would then be published.

## Consequences and trade-offs

- A reader can see that bad news exists in a withheld category but not what it says. That is intended.
- Titles, claim wording and question wording are kept unless a listed word occurs in them, because without them the
  figures mean nothing.
- Aporia cannot recall a file once it is downloaded, and does not control who receives it.

## Security, privacy, safety and evaluator-validity implications

This lowers the chance of sharing private text by accident. It is not anonymisation: a person may still be recognisable
from the claims themselves.

## Implementation, migration and validation

`src/reporting/redaction.ts`, `src/app/routes/reportShare.ts`, `src/app/views/sharedReport.ts`; no migration. Tests:
`tests/unit/report-redaction.test.ts` (every string of a full snapshot is classified; an unknown field is withheld;
figures are byte-equal), `tests/integration/report-share-workflows.test.ts`.

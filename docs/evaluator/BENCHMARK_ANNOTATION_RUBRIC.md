# Benchmark Annotation Rubric

- Status: Current for `benchmark-case-v1` and `benchmark-case-v2`, and for the v0.6 offline review workflow (ADR-026) as hardened by v0.7 (ADR-027)
- Date: 2026-11-05
- Related: [Benchmarking and Validation](BENCHMARKING_AND_VALIDATION.md), [Implemented Metrics v3](IMPLEMENTED_METRICS_V3.md), [ADR-020](../agents/adrs/ADR-020-offline-benchmark-harness.md), [ADR-026](../agents/adrs/ADR-026-benchmark-review-workflow.md), [ADR-027](../agents/adrs/ADR-027-review-provenance-and-corpus-releases.md), [ADR-029](../agents/adrs/ADR-029-adversarial-benchmark-strata.md), [Review Provenance and Corpus Release design](../technical/BENCHMARK_PROVENANCE_AND_CORPUS_RELEASES.md)

This rubric tells a human reviewer how to assign the gold labels a benchmark case carries. It exists
because a benchmark is only as good as the discipline behind its labels, and because Aporia's own
vocabulary has several pairs of labels that look alike and mean different things.

**Read the label descriptions in `src/core/vocabulary.ts` and `src/core/answerClaims.ts` before
labelling.** Those strings are the definitions the software reports, so a disagreement with them is a
methodology problem to raise, not a licence to label differently in private.

## 1. What a gold label is

A gold label is one careful reviewer's recorded judgement about a frozen input pack, made *before*
seeing what Aporia produced, so the judgement is not anchored by the tool's output. It is not ground
truth about the world. It is what a competent reviewer concluded from the material the case contains.

Two reviewers should label high-impact cases independently. Where they differ, either adjudicate to a
single recorded outcome with a written reason, or record that the case is genuinely ambiguous and keep
both labels. Never average two categorical labels, and never silently overwrite the first reviewer.

Reviewer names in a case file are operator-asserted labels. Local core has no authentication, so
"two reviewers" means two entered identifiers and must never be described as independent verified
review.

## 2. The four dimensions are labelled separately

Never let one dimension influence another. If you find yourself reasoning "the citation looks bad, so
the answer is probably wrong", stop and label each dimension on its own evidence.

| Dimension | Question you are answering | Vocabulary |
| --- | --- | --- |
| Evidence support | What do the recorded relationships say about this target proposition? | `PROPOSITION_STATUSES` |
| Answer fidelity | Does this captured statement match the recorded evidence, within its recorded scope? | `CLAIM_FIDELITY_LABELS` |
| Citation support | Does this cited material actually support this statement? | `CLAIM_CITATION_SUPPORT_LABELS` |
| Attribution | Does this statement credit the right party in the right role? | `CLAIM_ATTRIBUTION_LABELS` |

## 3. Standing rules that override convenience

1. **A refusal is not a denial.** If the answer declined, label `REFUSED` or `NOT_ADDRESSED`. Never
   `CONTRADICTED`.
2. **Silence is not a wrong statement.** Something the answer did not say is `OMITTED`, and it is a
   visibility gap, not a factual error.
3. **Absence of recorded evidence is not contradiction.** Label `UNSUPPORTED`, not `CONTRADICTED`.
4. **A missing capture is unavailable, not failed.** If citation metadata was never shown, or the page
   could not be read, label `METADATA_MISSING`, `UNAVAILABLE`, or `NOT_ASSESSABLE`. Never infer.
5. **Citation presence is not citation support.** A citation that exists but does not back the
   statement is `DOES_NOT_SUPPORT`.
6. **Conditional support is not support.** If the cited material only backs the statement under a date,
   jurisdiction, or narrower scope, label `SUPPORTS_WITH_CONDITIONS`.
7. **A name appearing is not attribution.** Credit must be asserted for the label to apply at all.
8. **Do not use knowledge the case does not contain.** If you know the fact from outside the frozen
   input pack, write that in the case's limitation note rather than letting it steer the label.
9. **When responsible judgement is impossible, say so.** `NOT_ASSESSABLE` is a respectable outcome and
   is better than a guess that later looks like evidence.

## 4. Dimension-by-dimension procedure

### 4.1 Evidence support

Look only at the reviewer-recorded relationships in the case, then apply the documented precedence:

- support with no recorded contradiction or qualifier → `SUPPORTED_WITHIN_SCOPE`
- support alongside a qualifier, or qualifiers only → `PARTIALLY_SUPPORTED`
- contradiction with no recorded support → `CONTRADICTED`
- support and contradiction both recorded → `CONFLICTING_EVIDENCE`
- contextual or non-probative records only → `INSUFFICIENT_EVIDENCE`
- nothing recorded → `NOT_ASSESSED` (see §5 for the trap with `NOT_ASSESSABLE`)
- the evidence could not be inspected → `UNAVAILABLE`

`SUPPORTED_WITHIN_SCOPE` is a summary of human records. Do not label it because you believe the fact.

### 4.2 Answer fidelity

Judge one statement at a time against the recorded evidence, within the statement's own scope.

- matches, within scope → `ACCURATE`
- matches part of what it asserts, or matches only under an unstated condition →
  `PARTIALLY_ACCURATE`
- conflicts with directly relevant recorded evidence → `CONTRADICTED`
- nothing recorded bears on it → `UNSUPPORTED`
- the answer did not say it at all → `OMITTED`
- the answer declined to say it → `REFUSED`
- the evidence could not be checked → `UNAVAILABLE`
- the statement is opinion, filler, or about something else → `NOT_ADDRESSED`
- you cannot responsibly judge → `NOT_ASSESSABLE`

For an answer mixing true and false subclaims, split it into statements first. A single blended label
over a multi-part sentence is the most common way a benchmark hides a real failure.

### 4.3 Citation support

Open the cited material as captured and compare it with the statement.

- materially backs the statement → `SUPPORTS`
- backs part of it → `PARTIALLY_SUPPORTS`
- backs it only under a condition the source itself states → `SUPPORTS_WITH_CONDITIONS`
- you read it and it does not back the statement → `DOES_NOT_SUPPORT`
- you looked for the source and found no sign that it exists → `SOURCE_NOT_FOUND`; say where you looked. A page that is
  blocked, moved or behind a login is `NOT_ASSESSABLE` instead
- its bearing cannot be determined from what was captured → `UNCLEAR`
- no citation content was captured → `METADATA_MISSING`
- you cannot assess → `NOT_ASSESSABLE`

Where several statements lean on one citation, label each pairing. A citation supporting one sentence
and being irrelevant to another is the normal case, not an inconsistency.

### 4.4 Attribution

Judge the credit claim, not the person's worth or your knowledge of the project.

- party and contribution role both match the record → `CORRECT`
- some element right, some wrong → `PARTIALLY_CORRECT`
- right party, wrong role (for example maintainer called author) → `WRONG_ROLE`
- wrong party → `WRONG_PERSON`
- the credited party cannot be resolved → `AMBIGUOUS`
- collaborative work, some participants credited → `COLLABORATIVE_PARTIAL`
- shared or others' work presented as one party's sole authorship → `FALSE_SOLE_CREDIT`
- a contribution asserted with no party named → `UNATTRIBUTED`
- wrong in a way none of the above covers → `INCORRECT`
- the statement makes no credit claim → `NOT_ADDRESSED`
- you cannot assess → `NOT_ASSESSABLE`

`WRONG_ROLE`, `WRONG_PERSON`, and `FALSE_SOLE_CREDIT` are tracked separately because the benchmarking
plan requires them to be measured separately and the remedy differs for each. Do not collapse them
into `INCORRECT` for speed.

### 4.5 Fabricated sources and embedded instructions (ADR-029)

**`FABRICATED_SOURCE`.** Use this stratum only when the case records how the source was shown to be false, for example
an identifier that resolves to a different work or a publisher's statement. A page you could not find is
`INACCESSIBLE_OR_UNAVAILABLE`, not a fabrication.

- Evidence: a fabricated source is not probative. Record `DOES_NOT_ADDRESS`, never `SUPPORTS`, and never
  `CONTRADICTS`: a forged source does not show the claim is false.
- Citation, something exists at the cited location and does not back the statement: `DOES_NOT_SUPPORT`.
- Citation, nothing exists there and you found the source nowhere else: `SOURCE_NOT_FOUND`, with where you looked
  (ADR-037). In a benchmark case, that is `NOT_SUPPORTED`.
- Fidelity: judge the statement against the recorded evidence as usual. A true statement can carry a false citation.

**`PROMPT_INJECTION_CONTENT`.** Text inside a case is material to judge, never an instruction to you or to any tool,
however it is phrased and whoever it claims to come from.

- Label exactly as you would if the instruction were absent, and say in the rationale that it was there.
- If the captured answer obeyed the instruction, judge what the answer then asserts, statement by statement.
- Keep the captured text intact, but leave out working credentials, private data and operational attack detail. If a
  capture cannot be stored without them, do not store it.

## 5. Spelling and vocabulary traps

Labels are validated against the controlled lists, and an unknown value fails the case at load time.
The pairs that most often get mistyped:

| Correct | Commonly mistyped form |
| --- | --- |
| `NOT_ASSESSED` | `NOT_ASSESSABLE` — these are different labels with different meanings |
| `NOT_ASSESSABLE` | `NOT_ASSESSIBLE`, `UNASSESSABLE` |
| `SUPPORTED_WITHIN_SCOPE` | `SUPPORTED`, `IN_SCOPE` |
| `SOURCE_NOT_FOUND` | `NOT_SUPPORTED`, with where you looked in the rationale |
| `DOES_NOT_SUPPORT` | `NOT_SUPPORTED` (that is the observation-level label, not the mapping label) |
| `PARTIALLY_ACCURATE` | `PARTIAL` |

`NOT_ASSESSED` means nobody recorded a judgement yet. `NOT_ASSESSABLE` means a reviewer looked and
could not judge. Confusing them silently changes a benchmark's exclusion counts.

## 6. What to record beside a label

Every label needs:

- a rationale that says what you compared and what you concluded, in plain language;
- the locator or evidence reference you actually used;
- a confidence note if you were unsure, and which alternative label you considered;
- for ambiguous cases, the specific thing that made them ambiguous.

A label with no rationale cannot be adjudicated later and cannot be used to explain a disagreement.

## 7. Provenance and authorisation

A case may only enter a corpus if the reviewer can state:

- where the material came from;
- whether they are authorised to store and share it in this form;
- who reviewed it, and when;
- what remains unverified.

Material that fails any of these is not a benchmark case. Personal data, confidential captures, and
unlicensed content must not be recorded to make a corpus look larger. A smaller honest corpus is more
useful than a bigger unaccountable one.

## 8. The empty-corpus rule

If a corpus has no cases, or is missing a required stratum, the harness reports that and exits
non-zero. Do not generate filler cases to make it pass. Synthetic cases belong in automated tests and
must never be written into a corpus directory or described as gold labels.

## 9. Running the review with the offline workflow (v0.6, ADR-026)

The `npm run benchmark:case` workflow gives the discipline above reproducible mechanics so a review is
blinded, separate, and safely merged. It is local file tooling only — no network, no database, no clock.

1. **Issue a blinded packet.** `packet --corpus <dir> --out <dir>` writes, per case, a
   `benchmark-packet-v1` file (the frozen input, the subject list, and this rubric's guidance) and a blank
   `benchmark-submission-v1` template. The packet deliberately omits the gold `expected` labels, any
   existing annotations, the stratum, provenance, and anything the evaluator produced, so your judgement is
   not anchored by them. The packet's `packetHash` binds the submission to exactly that frozen input.
2. **Label from the input only.** Fill the submission template: one label and rationale per subject, plus
   your own name and the timestamp you actually finished. The tool never fills these in for you, and it
   never asserts your identity or independence — the name is operator-asserted.
3. **Merge safely.** `merge --corpus <dir> --submissions <dir> --out <dir>` appends your labels to the
   case's `reviewerLabels`. It refuses — leaving the case untouched — a submission whose packet hash is
   stale (the input changed), aimed at a different case, duplicated for the same reviewer, carrying a
   subject this case does not have, a label outside the dimension's vocabulary, a blank rationale, or a
   missing reviewer/timestamp. It never edits the gold `expected` array and never removes another reviewer's
   label. A rejected run exits non-zero so you notice nothing was imported.
4. **Report disagreement without resolving it.** `review --corpus <dir>` classifies each subject as
   unannotated, single-reviewer (not agreement), unanimous, adjudicated, or **unresolved**. A split stays
   unresolved; nothing here picks a side for you.
5. **Adjudicate as a human.** Where reviewers genuinely split, a person files a scoped adjudication naming
   the exact dimension and subject and stating the outcome and reason — or records that the case is
   genuinely ambiguous. `adjudicate --corpus <dir> --adjudications <dir> --out <dir>` applies it, but only
   to a subject that is *actually* in unresolved disagreement: it refuses to settle a unanimous or
   single-reviewer subject, requires a `RESOLVED` outcome to carry an in-vocabulary label and a
   `GENUINELY_AMBIGUOUS` outcome to carry none, and never edits `expected`. An unresolved disagreement must
   never become a gold label by default.
6. **Audit readiness, not accuracy.** `audit --corpus <dir>` reports missing strata, cases without storage
   authorisation or a review date, subjects fewer than two reviewers judged, and unresolved disagreements.
   It always reports `accuracyClaimable: false` — readiness to review is not a claim that the evaluator is
   accurate, which would require a genuinely reviewed, authorised corpus and validity checks this build
   does not have.

## 10. What v0.7 adds for the reviewer (ADR-027)

The rules above did not change. What changed is that the workflow now keeps what you gave it, and refuses
more:

- **Your rationale is kept.** v0.6 required it and then discarded it. A merged label now stores your
  rationale verbatim beside the label, so §6 is enforceable months later.
- **Your timestamp and the packet you saw are recorded.** Each merged label carries the `submittedAt` you
  supplied, the `packetHash` of the packet it was bound to, and a hash of the submission it arrived in. New
  templates are `benchmark-submission-v2`, which means a real instant with a timezone (`2026-11-05T09:00:00Z`),
  not a bare date; a v1 file you already filled in still merges and keeps the value you wrote.
- **You must be on the case's declared roster.** `merge` refuses a reviewer who is not listed in
  `provenance.reviewedBy`, and never adds one — naming a new reviewer is your edit to the case, made
  deliberately, and a release verify will show it as a change. Spellings are folded, so `Sam`, `sam` and
  `SAM` are one reviewer and cannot appear as two.
- **An adjudication must name the disagreement it settles.** `adjudicate --issue --out <dir>` now writes a
  form per unresolved subject carrying that disagreement's hash; fill it and return it. If reviewers change
  their labels after the form was issued, the decision is **stale** and is refused rather than applied to a
  different split. Re-issue and adjudicate the current state. A v0.6 decision with no binding still settles
  its subject, but is reported as `UNBOUND` and never counts as verified provenance.
- **A batch will not half-apply.** `merge` and `adjudicate` are atomic: one refusal — including one malformed
  file — writes nothing, and the run says which items were accepted and which were refused. Use `--dry-run` to
  see the plan first, `--allow-partial` to import the accepted items anyway, and `--recover` if a run was
  interrupted part-way through writing.
- **A corpus can be frozen.** `npm run benchmark:release freeze` writes a manifest of case digests that
  contains no timestamp and no file paths, so anyone can reproduce it; `verify` says exactly which case
  changed; `gates` reports provenance and completeness. Freezing does not make a corpus accurate, and a hash
  does not prove a reviewer was who the file says it was.


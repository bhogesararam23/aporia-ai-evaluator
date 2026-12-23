# Delegated Decisions, 2026-12-23

On 2026-12-23 the project owner told the agent to look at all open decisions and "approve or reject or partially approve
it yourself". This is the record of what the agent decided under that delegation.

**What this is not.** It is not an independent review. The agent wrote ADR-029 to ADR-038 and is accepting its own work
in those cases. The owner has not read each record. The owner can reverse any line here with a new ADR.

**How each was judged.** The decision text was compared with the code, the tests and the project's own rules. Accepted
means "this is the direction in force". It does not mean released, audited, or validated on real cases.

## Architecture decisions

| ADR | Outcome | Reason or condition |
|---|---|---|
| 008 Single TypeScript package | Accepted | Boundaries are checked by a tool. Splitting into packages needs a new ADR |
| 009 Deterministic evidence rule | Accepted, amended by 025 | One rule, no score, human conclusions kept beside it |
| 010 Manual capture only | Accepted | Matches the rule against invented provider coverage |
| 011 Local HTML only | Accepted, extended by 030 | Nothing is fetched; network checks read "unavailable" |
| 012 Loopback, one operator | Accepted | Holds only while the application stays on one computer. Any remote use needs a new ADR and accounts first |
| 013 Immutable reports | Accepted, extended by 033 | Corrections make a new report |
| 014 Coverage by intent group | Accepted | Repeated prompts for one intent no longer inflate coverage |
| 015 Recorded, not verified | Accepted | The wording the whole product depends on |
| 016 Achievement records | Accepted | Local records and downloads only. Publishing is not approved |
| 017 Backup and restore | Accepted | Backups are not encrypted, and the document says so |
| 018 Statements within answers | Accepted | Quotes are checked against the stored answer |
| 019 Statement-level metrics | Accepted, amended by 023 and 037 | Kept to read older reports |
| 020 Benchmark harness | Accepted, amended by 029 and 038 | It refuses to claim accuracy without real cases |
| 021 Findings and retests | Accepted, amended by 024 | "Improved" needs a recorded comparison |
| 022 Benchmark layer | Accepted | The judge cannot reach live data |
| 023 Eligibility, `metrics-v4` | Accepted, amended by 037 | A refusal can no longer score as an accurate statement |
| 024 Retest provenance | Accepted | A status names the comparison it rests on |
| **025 Count underlying sources** | **Accepted in part** | See below |
| 026 Benchmark review workflow | Accepted, amended by 027 | Reviewers stay blind; disagreement stays visible |
| 027 Review provenance and releases | Accepted | See the answered questions below |
| 028 Runs bound to a release | Accepted | See the answered questions below |
| 029 Adversarial strata | Accepted, its open question closed by 037 | |
| 030 Crawler policy from supplied files | Accepted | "Allowed" is never shown as "crawled" |
| 031 Citation to source | Accepted | A person decides; nothing is matched silently |
| 032 Disputes | Accepted | One operator decides their own disputes, so this is a record, not independent review |
| 033 Report redaction | Accepted | A withheld copy is not anonymous, and the page says so |
| 034 Source checks | Accepted | |
| 035 Benchmark lock and planning | Accepted | |
| 036 Runs over time | Accepted | No trend figure |
| 037 Cited source not found | Accepted, new | Closes the scoring question of 029 |
| 038 Benchmark labels | Accepted, new | Without it no reviewer could have followed the rubric |

### ADR-025: accepted in part

- **Accepted:** corroboration is counted by underlying source, and `evidence-aggregation-v2` is the rule for new reports.
- **Rejected:** the statement that some propositions will drop from supported to partly supported or insufficient. The
  decision text itself says that only the count changes, and the code does that. A verdict label describes which
  relationships were recorded, and a single self-published source already gives "supported within scope" with a caveat.
  Making a related source weaker than that would be a new rule, not this one.
- **Changed before switching on:** the wording called sources of unknown origin "independent" and could say "across 0
  distinct sources". Both are fixed.

### Questions left in ADR-027 and ADR-028

| Question | Answer |
|---|---|
| Merge writes nothing if one submission is refused | Approved. A half-applied review is worse than a repeated command |
| Decisions from before v0.7 that name no disagreement: may they block a release? | They stay a warning. No such real decision exists |
| Is a release id from content enough? | Yes, as an integrity check. It proves no authorship, and nothing here claims that |
| Refuse to overwrite an existing file | Approved. Identical bytes may be written again |
| Make `--release` compulsory | Rejected for now. It would force invented releases before a real one exists. Decide again with the first real release |
| A new report version with one fixed key order | Rejected. The receipt already holds a hash that does not depend on order |

## Other decisions

| Subject | Outcome |
|---|---|
| Citation to a source that does not exist | It counts as a citation that supports nothing, and the reviewer says where they looked (ADR-037) |
| Application version | 0.9.0. It had stayed at 0.4.0 only because ADR-025 was open. This is a version number, not a release |
| Publishing, AI providers, accounts, remote access | Not approved. Each needs its own ADR, and provider or publishing work needs the owner to choose the service and accept its terms |
| License | No license for now, so all rights stay with the owner. Granting one cannot be taken back for copies already received, so the agent did not choose one |

## Left to the owner

These act outside the repository's files, or cannot be decided for somebody else:

- **Protecting `main`.** Recommended: require a pull request and the six Linux, Windows and macOS checks. Not applied,
  because it changes how the owner can push.
- **Merging pull request #12.** Done later the same day: the owner asked the agent to merge it once the checks passed.
- **Choosing a license**, if others should be allowed to use the code.
- **Real benchmark cases and reviewers.** Nobody can be appointed on paper. No accuracy figure can exist before this.

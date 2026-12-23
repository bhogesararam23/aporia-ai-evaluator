/**
 * Withholding parts of a report before it is shared (ADR-033).
 *
 * Every piece of text in a snapshot is classified by its position. Text in a position this file does not know is
 * withheld, so a field added later cannot leak by being forgotten. Withheld text is replaced by a visible marker and
 * counted; the reader always learns that something is missing and what kind of thing it was. Figures never change.
 */
import type { ReportRedaction, ReportSnapshot } from './types.ts';

export const REPORT_REDACTION_VERSION = 'report-redaction-v1';

export const REDACTION_CATEGORIES = [
  'PEOPLE',
  'ANSWERS',
  'EVIDENCE',
  'ADDRESSES',
  'NOTES',
  'WEBSITE',
  'FINDINGS',
  'DISPUTES',
] as const;
export type RedactionCategory = (typeof REDACTION_CATEGORIES)[number];

export const REDACTION_CATEGORY_LABELS: Record<RedactionCategory | 'UNCLASSIFIED', string> = {
  PEOPLE: 'Names of reviewers, operators, owners and authors',
  ANSWERS: 'Captured AI answers, quotes and citation text',
  EVIDENCE: 'Evidence excerpts and their locations',
  ADDRESSES: 'Web addresses',
  NOTES: 'Notes, reasons and descriptions written by the operator',
  WEBSITE: 'Text taken from the supplied web page, robots.txt or sitemap',
  FINDINGS: 'Tracked findings',
  DISPUTES: 'Disputes and what they challenge',
  UNCLASSIFIED: 'Text this version of Aporia could not classify',
};

/**
 * `CODE` is an identifier, date, version, figure label or fixed vocabulary: kept, and never searched for words to
 * withhold, because changing one would break the report. `TEXT` is wording that is kept but searched.
 */
type Classification = 'CODE' | 'TEXT' | readonly RedactionCategory[];

const WEBSITE_TEXT = ['WEBSITE', 'ADDRESSES'] as const;

/** Exact position → classification. `[]` stands for any item of a list. */
const RULES: Readonly<Record<string, Classification>> = {
  schemaVersion: 'CODE',
  templateVersion: 'CODE',
  'report.title': 'TEXT',
  'report.generatedAt': 'CODE',
  'report.methodologyVersion': 'CODE',
  'report.metricsVersion': 'CODE',
  'report.evidenceRuleVersion': 'CODE',
  'project.name': 'TEXT',
  'project.description': ['NOTES'],
  'project.primaryDomain': ['ADDRESSES'],
  'scope.subject': 'TEXT',
  'scope.authorization': 'TEXT',
  'scope.exclusions[]': 'TEXT',
  'methodology.answerSource': 'TEXT',
  'methodology.evidenceAggregation': 'TEXT',
  'methodology.metricDefinitionsVersion': 'CODE',
  'methodology.websiteAuditVersions[]': 'CODE',
  'methodology.querySetVersions[]': 'TEXT',
  'claims[].status': 'CODE',
  'claims[].propositions[].text': 'TEXT',
  'claims[].propositions[].evidenceRequirements': 'TEXT',
  'claims[].propositions[].expectedAnswerCriterion': 'TEXT',
  'claims[].propositions[].ambiguityNotes': ['NOTES'],
  'claims[].propositions[].derivedStatus.status': 'CODE',
  'claims[].propositions[].derivedStatus.rationale': 'TEXT',
  'claims[].propositions[].derivedStatus.ruleVersion': 'CODE',
  'claims[].propositions[].derivedStatus.notes[]': 'TEXT',
  'claims[].propositions[].primaryConclusion.status': 'CODE',
  'claims[].propositions[].primaryConclusion.rationale': ['NOTES'],
  'claims[].propositions[].primaryConclusion.method': 'CODE',
  'claims[].propositions[].primaryConclusion.version': 'CODE',
  'claims[].propositions[].primaryConclusion.reviewer': ['PEOPLE'],
  'claims[].propositions[].evidence[].relationship.relation': 'CODE',
  'claims[].propositions[].evidence[].relationship.rationale': ['NOTES'],
  'claims[].propositions[].evidence[].relationship.reviewer': ['PEOPLE'],
  'claims[].propositions[].evidence[].relationship.supersededBy': 'CODE',
  'claims[].propositions[].evidence[].evidence.locator': ['EVIDENCE'],
  'claims[].propositions[].evidence[].evidence.excerpt': ['EVIDENCE'],
  // A digest of a short excerpt can be matched by guessing the excerpt.
  'claims[].propositions[].evidence[].evidence.excerptDigest': ['EVIDENCE'],
  'claims[].propositions[].evidence[].source.title': 'TEXT',
  'claims[].propositions[].evidence[].source.canonicalUri': ['ADDRESSES'],
  'claims[].propositions[].evidence[].source.publisher': 'TEXT',
  'claims[].propositions[].evidence[].source.author': ['PEOPLE'],
  'claims[].propositions[].evidence[].source.sourceType': 'CODE',
  'claims[].propositions[].evidence[].source.independence': 'CODE',
  'claims[].propositions[].evidence[].source.publicationDate': 'CODE',
  'claims[].propositions[].evidence[].source.language': 'CODE',
  'claims[].propositions[].evidence[].source.notes': ['NOTES'],
  'claims[].propositions[].assessmentHistory[].evidenceSnapshot[]': 'CODE',
  'querySets[].name': 'TEXT',
  'querySets[].status': 'CODE',
  'querySets[].description': ['NOTES'],
  'querySets[].locale': 'CODE',
  'querySets[].approvedBy': ['PEOPLE'],
  'querySets[].queries[].text': 'TEXT',
  'querySets[].queries[].intent': 'CODE',
  'querySets[].queries[].locale': 'CODE',
  'querySets[].queries[].region': 'CODE',
  'querySets[].queries[].expectedElements': 'TEXT',
  'querySets[].queries[].inclusionRationale': ['NOTES'],
  'runs[].name': 'TEXT',
  'runs[].status': 'CODE',
  'runs[].querySetName': 'TEXT',
  'runs[].providerLabel': 'TEXT',
  'runs[].modelLabel': 'TEXT',
  'runs[].interfaceLabel': 'TEXT',
  'runs[].groundingMode': 'CODE',
  'runs[].locale': 'CODE',
  'runs[].region': 'CODE',
  'runs[].captureFrom': 'CODE',
  'runs[].captureTo': 'CODE',
  'runs[].conditions': ['NOTES'],
  'runs[].notes': ['NOTES'],
  'runs[].createdBy': ['PEOPLE'],
  'runs[].observations[].queryTextSnapshot': 'TEXT',
  'runs[].observations[].queryIntentSnapshot': 'CODE',
  'runs[].observations[].status': 'CODE',
  'runs[].observations[].statusEligibility': 'CODE',
  'runs[].observations[].answerText': ['ANSWERS'],
  'runs[].observations[].errorNote': ['NOTES'],
  'runs[].observations[].citationCapture': 'CODE',
  'runs[].observations[].contextNotes': ['NOTES'],
  'runs[].observations[].voidReason': ['NOTES'],
  'runs[].observations[].citations[].url': ['ADDRESSES'],
  'runs[].observations[].citations[].title': ['ANSWERS'],
  'runs[].observations[].citations[].snippet': ['ANSWERS'],
  'runs[].observations[].citations[].voidReason': ['NOTES'],
  'runs[].observations[].assessments[].dimension': 'CODE',
  'runs[].observations[].assessments[].label': 'CODE',
  'runs[].observations[].assessments[].rationale': ['NOTES'],
  'runs[].observations[].assessments[].reviewer': ['PEOPLE'],
  'runs[].observations[].assessments[].attributionRole': 'CODE',
  'runs[].observations[].answerClaims[].quoteText': ['ANSWERS'],
  'runs[].observations[].answerClaims[].paraphrase': ['ANSWERS'],
  'runs[].observations[].answerClaims[].statementKind': 'CODE',
  'runs[].observations[].answerClaims[].offsetBasis': 'CODE',
  'runs[].observations[].answerClaims[].relevance': 'CODE',
  'runs[].observations[].answerClaims[].propositionLinks[].relation': 'CODE',
  'runs[].observations[].answerClaims[].citationMappings[].support': 'CODE',
  'runs[].observations[].answerClaims[].citationSupports[]': 'CODE',
  'comparisons[].reasons[]': 'TEXT',
  'websiteAudits[].label': 'TEXT',
  'websiteAudits[].inputMethod': 'CODE',
  'websiteAudits[].inputFilename': ['WEBSITE'],
  'websiteAudits[].contentHash': ['WEBSITE'],
  'websiteAudits[].methodologyVersion': 'CODE',
  'sitePolicyAudits[].label': 'TEXT',
  'sitePolicyAudits[].siteUrl': ['ADDRESSES'],
  'sitePolicyAudits[].methodologyVersion': 'CODE',
  'citedPages[].identity': ['ADDRESSES'],
  'citedPages[].sourceTitles[]': 'TEXT',
  'remediation[].priority': 'CODE',
  'remediation[].relatedType': 'CODE',
  'remediation[].action': 'TEXT',
  'remediation[].rationale': 'TEXT',
  'findings[].reference': 'CODE',
  'findings[].title': ['FINDINGS'],
  'findings[].observedIssue': ['FINDINGS'],
  'findings[].supportingEvidence': ['FINDINGS'],
  'findings[].cause': 'CODE',
  'findings[].severity': 'CODE',
  'findings[].severityRationale': ['FINDINGS', 'NOTES'],
  'findings[].recommendedAction': ['FINDINGS'],
  'findings[].ownerLabel': ['PEOPLE'],
  'findings[].status': 'CODE',
  'findings[].statusRationale': ['FINDINGS', 'NOTES'],
  'findings[].reportSuggestionKey': 'CODE',
  'findings[].firstObservedAt': 'CODE',
  'findings[].lastObservedAt': 'CODE',
  'findings[].createdBy': ['PEOPLE'],
  'findings[].references[].type': 'CODE',
  'findings[].updates[].previousStatus': 'CODE',
  'findings[].updates[].newStatus': 'CODE',
  'findings[].updates[].note': ['FINDINGS', 'NOTES'],
  'findings[].updates[].actor': ['PEOPLE'],
  'findings[].comparisons[].outcome': 'CODE',
  'findings[].comparisons[].reasons[]': 'TEXT',
  'findings[].comparisons[].statementNote': ['FINDINGS', 'NOTES'],
  'findings[].comparisons[].createdBy': ['PEOPLE'],
  'disputes[].subjectType': 'CODE',
  'disputes[].subjectLabel': ['DISPUTES'],
  'disputes[].challengedStatement': ['DISPUTES'],
  'disputes[].status': 'CODE',
  'disputes[].receivedAt': 'CODE',
  'disputes[].latestRationale': ['DISPUTES', 'NOTES'],
  'limitations[]': 'TEXT',
};

/** Shapes that repeat in several places. Tried in order after the exact positions. */
const PATTERN_RULES: readonly (readonly [RegExp, Classification])[] = [
  // Figures, their definitions and exclusion codes. Written by Aporia, never by the operator.
  [/^runs\[\]\.metrics\./, 'CODE'],
  [/^comparisons\[\]\.metricDeltas\[\]\./, 'CODE'],
  [/^runs\[\]\.observations\[\]\.answerClaims\[\]\.labels\.[A-Z_]+$/, 'CODE'],
  // The metadata read out of the supplied page.
  [/^websiteAudits\[\]\.metadata\./, WEBSITE_TEXT],
  [/^(?:websiteAudits|sitePolicyAudits)\[\]\.findings\[\]\.(?:code|severity|category)$/, 'CODE'],
  [
    /^(?:websiteAudits|sitePolicyAudits)\[\]\.findings\[\]\.(?:title|observation|rationale|recommendation|locator)$/,
    WEBSITE_TEXT,
  ],
  [/(?:^|\.)unavailableChecks\[\]\.(?:code|label|reason)$/, 'CODE'],
  [/^(?:targetEntity|entities\[\])\.(?:type|identityStatus)$/, 'CODE'],
  [/^(?:targetEntity|entities\[\])\.(?:canonicalName|alternateNames\[\])$/, 'TEXT'],
  [/^(?:targetEntity|entities\[\])\.publicUrls\[\]$/, ['ADDRESSES']],
  [/^(?:targetEntity|entities\[\])\.(?:identityMethod|identityScope|notes)$/, ['NOTES']],
  [/^claims\[\]\.(?:currentRevision|revisions\[\])\.text$/, 'TEXT'],
  [/^claims\[\]\.(?:currentRevision|revisions\[\])\.sourceUrl$/, ['ADDRESSES']],
  [/^claims\[\]\.(?:currentRevision|revisions\[\])\.(?:intendedMeaning|timeScope)$/, ['NOTES']],
  [/^claims\[\]\.(?:currentRevision|revisions\[\])\.(?:locale|decompositionVersion)$/, 'CODE'],
  [/^claims\[\]\.(?:currentRevision|revisions\[\])\.createdBy$/, ['PEOPLE']],
  [
    /^claims\[\]\.propositions\[\]\.(?:humanAssessment|assessmentHistory\[\])\.(?:label|method)$/,
    'CODE',
  ],
  [
    /^claims\[\]\.propositions\[\]\.(?:humanAssessment|assessmentHistory\[\])\.rationale$/,
    ['NOTES'],
  ],
  [
    /^claims\[\]\.propositions\[\]\.(?:humanAssessment|assessmentHistory\[\])\.reviewer$/,
    ['PEOPLE'],
  ],
  // Local record identifiers are random, and the report uses them to connect its own rows.
  [/(?:^|\.)(?:id|[a-z][A-Za-z]*Id)$/, 'CODE'],
  [/(?:^|\.)(?:at|[a-z][A-Za-z]*At)$/, 'CODE'],
];

/** How a piece of text is treated, or `null` for a position nobody has classified. */
export function classifyReportText(path: string): Classification | null {
  const exact = RULES[path];
  if (exact !== undefined) {
    return exact;
  }
  return PATTERN_RULES.find(([pattern]) => pattern.test(path))?.[1] ?? null;
}

export function withheldMarker(category: RedactionCategory | 'UNCLASSIFIED' | 'TERM'): string {
  return category === 'TERM' ? '[withheld]' : `[withheld: ${category.toLowerCase()}]`;
}

export interface RedactionChoices {
  readonly categories: readonly RedactionCategory[];
  /** Words to blank out of the text that is kept. Matched without regard to case. */
  readonly terms: readonly string[];
}

function termPattern(terms: readonly string[]): RegExp | null {
  const usable = [...new Set(terms.map((term) => term.trim().normalize('NFC')))]
    .filter((term) => term !== '')
    // Longest first, so "Ann Example" is matched whole before "Ann".
    .sort((left, right) => right.length - left.length || (left < right ? -1 : 1));
  if (usable.length === 0) {
    return null;
  }
  const escaped = usable.map((term) =>
    term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'),
  );
  return new RegExp(escaped.join('|'), 'giu');
}

/**
 * A copy of the snapshot with the chosen text withheld, and a disclosure of what was.
 *
 * The original is never modified: a stored report is immutable, and this is a derived document.
 */
export function redactReport(snapshot: ReportSnapshot, choices: RedactionChoices): ReportSnapshot {
  const chosen = new Set<RedactionCategory>(choices.categories);
  const pattern = termPattern(choices.terms);
  const withheld = new Map<RedactionCategory | 'UNCLASSIFIED', number>();
  let termReplacements = 0;

  const text = (value: string, path: string, parent: Record<string, unknown> | null): string => {
    let rule = classifyReportText(path);
    if (path.startsWith('remediation[].') && isPageSuggestion(parent) && rule === 'TEXT') {
      // This suggestion repeats a page finding word for word.
      rule = WEBSITE_TEXT;
    }
    if (rule === 'CODE') {
      return value;
    }
    if (rule === null) {
      withheld.set('UNCLASSIFIED', (withheld.get('UNCLASSIFIED') ?? 0) + 1);
      return withheldMarker('UNCLASSIFIED');
    }
    const category = rule === 'TEXT' ? undefined : rule.find((entry) => chosen.has(entry));
    if (category !== undefined && value !== '') {
      withheld.set(category, (withheld.get(category) ?? 0) + 1);
      return withheldMarker(category);
    }
    return pattern === null
      ? value
      : value.normalize('NFC').replace(pattern, () => {
          termReplacements += 1;
          return withheldMarker('TERM');
        });
  };

  const walk = (value: unknown, path: string, parent: Record<string, unknown> | null): unknown => {
    if (typeof value === 'string') {
      return text(value, path, parent);
    }
    if (Array.isArray(value)) {
      return value.map((item) => walk(item, `${path}[]`, parent));
    }
    if (typeof value === 'object' && value !== null) {
      const source = value as Record<string, unknown>;
      return Object.fromEntries(
        Object.entries(source).map(([key, item]) => [
          key,
          walk(item, path === '' ? key : `${path}.${key}`, source),
        ]),
      );
    }
    return value;
  };

  const copy = walk(snapshot, '', null) as ReportSnapshot;
  const order = [...REDACTION_CATEGORIES, 'UNCLASSIFIED'] as const;
  const redaction: ReportRedaction = {
    version: REPORT_REDACTION_VERSION,
    // A chosen category with nothing in it is still listed: "0" and "not chosen" mean different things.
    withheld: order
      .filter((category) =>
        category === 'UNCLASSIFIED' ? withheld.has(category) : chosen.has(category),
      )
      .map((category) => ({
        category,
        label: REDACTION_CATEGORY_LABELS[category],
        fields: withheld.get(category) ?? 0,
      })),
    termReplacements,
  };
  return { ...copy, redaction };
}

function isPageSuggestion(parent: Record<string, unknown> | null): boolean {
  return parent?.['relatedType'] === 'website_audit';
}

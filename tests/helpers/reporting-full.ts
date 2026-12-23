/** A snapshot with every optional section and field filled in, for tests that must see all of them. */
import { buildReportSnapshot } from '../../src/reporting/snapshot.ts';
import type { ReportSnapshot } from '../../src/reporting/types.ts';
import { answerClaim, baseInput } from './reporting.ts';

const AT = '2026-12-01T00:00:00.000Z';

/** Replace every `null` with text naming its position, so an optional field cannot hide from a test. */
function fill(value: unknown, path = ''): unknown {
  if (value === null) {
    return `filled ${path}`;
  }
  if (Array.isArray(value)) {
    return value.map((item) => fill(item, `${path}[]`));
  }
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        // Figures are numbers or null, and an assessment is a record or null; text there could not be stored.
        key === 'metrics' || key === 'humanAssessment' || key === 'metricDeltas'
          ? item
          : fill(item, path === '' ? key : `${path}.${key}`),
      ]),
    );
  }
  return value;
}

export function fullSnapshot(): ReportSnapshot {
  const base = baseInput();
  const finding = {
    code: 'x',
    severity: 'BLOCKING',
    category: 'INDEXABILITY',
    title: 'Page finding title',
    observation: 'Page finding observation',
    rationale: 'Page finding rationale',
    recommendation: 'Page finding recommendation',
    locator: 'Page finding locator',
  };
  const snapshot = buildReportSnapshot({
    ...base,
    targetEntity:
      base.targetEntity === null ? null : { ...base.targetEntity, alternateNames: ['Other name'] },
    runs: base.runs.map((run) => ({
      ...run,
      observations: run.observations.map((observation) => ({
        ...observation,
        answerClaims: [
          { ...answerClaim(`acs_${observation.id}`), citationSupports: ['SUPPORTS' as const] },
        ],
      })),
    })),
    websiteAudits: base.websiteAudits.map((audit) => ({ ...audit, findings: [finding] })),
    findings: [
      {
        referenceNumber: 1,
        title: 'Finding title',
        observedIssue: 'Finding issue',
        supportingEvidence: 'Finding evidence',
        cause: 'OTHER',
        severity: 'LOW',
        severityRationale: 'Finding severity reason',
        recommendedAction: 'Finding action',
        ownerLabel: 'Finding owner',
        status: 'OPEN',
        statusRationale: null,
        reportSuggestionKey: null,
        firstObservedAt: AT,
        lastObservedAt: AT,
        createdBy: 'Finding creator',
        createdAt: AT,
        updatedAt: AT,
        references: [{ type: 'run', targetId: 'run_1' }],
        updates: [
          {
            sequence: 1,
            previousStatus: null,
            newStatus: 'OPEN',
            note: 'Finding update note',
            actor: 'Finding actor',
            at: AT,
            comparisonIndex: 0,
          },
        ],
        comparisons: [
          {
            baseRunId: 'run_1',
            laterRunId: 'run_1',
            comparable: false,
            outcome: 'INCONCLUSIVE',
            reasons: ['Same run.'],
            statementNote: null,
            createdBy: 'Comparison creator',
            at: AT,
          },
        ],
      },
    ],
    disputes: [
      {
        referenceNumber: 1,
        subjectType: 'CLAIM',
        subjectId: 'clm_1',
        subjectLabel: 'Disputed record',
        challengedStatement: 'Disputed statement',
        status: 'OPEN',
        unresolved: true,
        receivedAt: '2026-12-01',
        latestRationale: null,
        latestAt: AT,
      },
    ],
    sitePolicyAudits: [
      {
        id: 'spa_1',
        label: 'Policy check',
        siteUrl: 'https://policy.example/',
        auditedAt: AT,
        methodologyVersion: 'site-policy-audit-v1',
        hasRobots: true,
        hasSitemap: true,
        findings: [finding],
        unavailableChecks: [{ code: 'LIVE', label: 'Live file', reason: 'Not fetched.' }],
      },
    ],
    citedPages: [
      {
        identity: 'https://cited.example/a',
        citations: 1,
        linkedCitations: 1,
        sourceTitles: ['Cited source'],
      },
    ],
  });
  return fill(snapshot) as ReportSnapshot;
}

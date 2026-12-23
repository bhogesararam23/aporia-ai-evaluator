import { APP_NAME, APP_VERSION } from '../../version.ts';
import { html, type Html } from './html.ts';

const NOTICES: Record<string, string> = {
  'project-created': 'Project created.',
  'project-updated': 'Project profile updated.',
  'project-deleted': 'Project and its local records were deleted.',
  'entity-created': 'Entity added.',
  'entity-updated': 'Entity updated.',
  'target-set': 'Target entity updated.',
  'claim-created': 'Claim revision recorded.',
  'revision-created': 'New claim revision recorded; review status reset.',
  'proposition-added': 'Proposition added.',
  'claim-status': 'Claim status updated.',
  'source-created': 'Source recorded.',
  'source-checked': 'Check recorded. The source and its evidence are unchanged.',
  'evidence-created': 'Evidence and relationship recorded.',
  'relationship-superseded': 'Evidence relationship superseded. The prior record is retained.',
  'proposition-assessed': 'Reviewed proposition assessment recorded.',
  'query-set-created': 'Query set draft created.',
  'query-added': 'Query added to the draft.',
  'query-removed': 'Query removed from the draft.',
  'query-set-approved': 'Query set approved and frozen.',
  'query-set-cloned': 'New draft version created from the approved set.',
  'run-created': 'Manual capture run created.',
  'observation-added': 'Observation recorded.',
  'observations-imported': 'Observations imported.',
  'citation-added': 'Citation recorded.',
  'observation-voided': 'Observation voided. The original record is retained.',
  'citation-voided': 'Citation voided. The original record is retained.',
  'observation-assessed': 'Observation assessment recorded.',
  'answer-claim-created':
    'Statement recorded and located inside the captured answer. The answer itself was not changed.',
  'answer-claim-revised':
    'New statement revision recorded. The earlier wording and its assessments are retained.',
  'answer-claim-voided':
    'Statement voided. It leaves the metrics and stays readable in the review history.',
  'answer-claim-linked': 'Statement linked to a target proposition.',
  'answer-claim-link-superseded':
    'Corrected relationship recorded. The earlier link is retained as history.',
  'answer-claim-citation-mapped': 'Citation mapped to this statement.',
  'answer-claim-mapping-superseded':
    'Corrected citation support recorded. The earlier assessment is retained.',
  'answer-claim-assessed': 'Statement assessment recorded.',
  'finding-created':
    'Finding recorded and left open. Nothing has been accepted, fixed, or measured yet.',
  'finding-transitioned': 'Status change appended to the finding history.',
  'finding-updated':
    'Finding amended. The status was not changed, and the earlier wording is kept.',
  'finding-referenced': 'Record linked. The finding points at the record, not at a copy of it.',
  'finding-reference-removed': 'Link removed. The finding itself and its history are unchanged.',
  'finding-comparison-recorded':
    'Retest comparison stored. It describes two captures; it does not show that anything caused a change.',
  'dispute-recorded': 'Dispute recorded. The challenged record is unchanged.',
  'dispute-updated': 'Step recorded.',
  'citation-linked': 'Citations linked to the source.',
  'citation-link-withdrawn': 'Link withdrawn. The earlier record is retained.',
  'run-finalized': 'Run finalized and frozen.',
  'run-cancelled': 'Run cancelled.',
  'audit-created': 'Local HTML audit recorded.',
  'site-policy-created': 'Crawler-policy check recorded.',
  'report-generated': 'Report snapshot generated.',
  'project-exported': 'Project export prepared.',
  'achievement-created': 'Achievement record created as a draft.',
  'achievement-revision-created': 'New achievement revision created; approval is required again.',
  'achievement-approved': 'Revision approved for local publication. Nothing was published.',
  'achievement-exported': 'Achievement export prepared locally.',
};

export function noticeMessage(code: string | null): string | null {
  if (code === null) {
    return null;
  }
  return NOTICES[code] ?? null;
}

function noticeBanner(code: string | null): Html {
  const message = noticeMessage(code);
  if (message === null) {
    return html``;
  }
  return html`<div class="notice" role="status">${message}</div>`;
}

export interface ProjectNavOptions {
  projectId: string;
  current: string;
}

const PROJECT_LINKS = [
  { key: 'overview', label: 'Overview', suffix: '' },
  { key: 'search', label: 'Search', suffix: '/search' },
  { key: 'entities', label: 'Entities', suffix: '/entities' },
  { key: 'claims', label: 'Claims', suffix: '/claims' },
  { key: 'sources', label: 'Sources', suffix: '/sources' },
  { key: 'query-sets', label: 'Query sets', suffix: '/query-sets' },
  { key: 'runs', label: 'Runs', suffix: '/runs' },
  { key: 'trends', label: 'Change over time', suffix: '/trends' },
  { key: 'citations', label: 'Cited pages', suffix: '/citations' },
  { key: 'audits', label: 'HTML audits', suffix: '/audits' },
  { key: 'crawler-policy', label: 'Crawler policy', suffix: '/crawler-policy' },
  { key: 'achievements', label: 'Achievements', suffix: '/achievements' },
  { key: 'findings', label: 'Findings', suffix: '/findings' },
  { key: 'disputes', label: 'Disputes', suffix: '/disputes' },
  { key: 'reports', label: 'Reports', suffix: '/reports' },
  { key: 'activity', label: 'Activity', suffix: '/activity' },
] as const;

export function projectNav(options: ProjectNavOptions): Html {
  return html`
    <nav class="subnav" aria-label="Project sections">
      <ul>
        ${PROJECT_LINKS.map((link) => {
          const href = `/projects/${options.projectId}${link.suffix}`;
          const current = options.current === link.key;
          return html`<li>
            <a href="${href}" ${current ? html`aria-current="page"` : ''}>${link.label}</a>
          </li>`;
        })}
      </ul>
    </nav>
  `;
}

export interface LayoutOptions {
  title: string;
  body: Html;
  notice?: string | null;
  navigation?: Html;
}

export function layout(options: LayoutOptions): Html {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <title>${options.title} · ${APP_NAME}</title>
        <link rel="stylesheet" href="/assets/app.css" />
      </head>
      <body>
        <a class="skip-link" href="#main">Skip to content</a>
        <header class="site-header">
          <div class="container header-inner">
            <a class="brand" href="/">${APP_NAME}</a>
            <span class="local-badge">Local core v${APP_VERSION} · no external providers</span>
          </div>
        </header>
        ${options.navigation ?? ''}
        <main id="main" class="container" tabindex="-1">
          ${noticeBanner(options.notice ?? null)} ${options.body}
        </main>
        <footer class="site-footer">
          <div class="container">
            <p>
              Local-first evidence review. Data stays in the local SQLite database unless you export
              it. Aporia does not call providers, crawl the web, or guarantee indexing, caching, or
              citations.
            </p>
          </div>
        </footer>
      </body>
    </html>`;
}

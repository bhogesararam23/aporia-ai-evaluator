import {
  analyzeSitePolicy,
  CRAWLER_CATALOGUE_CHECKED_ON,
  CRAWLER_CATALOGUE_NOTE,
  CRAWLER_PURPOSES,
  CRAWLER_PURPOSE_LABELS,
  FINDING_SEVERITY_LABELS,
  MAX_POLICY_PATHS,
  policyPath,
  type SitePolicyAnalysis,
} from '../../website/index.ts';
import { httpUrl, requiredText, type ValidationIssue } from '../../core/validation.ts';
import { AppError } from '../../errors.ts';
import { appendAuditEvent } from '../../persistence/audit.ts';
import { getProjectOrThrow } from '../../persistence/repositories/projects.ts';
import {
  createSitePolicyAudit,
  getSitePolicyAudit,
  listSitePolicyAudits,
  type SitePolicyAuditRecord,
} from '../../persistence/repositories/sitePolicyAudits.ts';
import { htmlResponse, jsonResponse, redirectWithNotice } from '../http/responses.ts';
import { writeContext, type RequestContext, type RouteDefinition } from '../http/types.ts';
import {
  csrfField,
  definitionRow,
  emptyState,
  errorSummary,
  formatDateTime,
  pageHeader,
  statusBadge,
  submitButton,
  textareaField,
  textField,
  valueOf,
} from '../views/components.ts';
import { externalLink, html, type Html } from '../views/html.ts';
import { layout, projectNav } from '../views/layout.ts';

function page(title: string, body: Html, projectId: string, notice: string | null = null): Html {
  return layout({
    title,
    body,
    notice,
    navigation: projectNav({ projectId, current: 'crawler-policy' }),
  });
}

function policyForm(context: RequestContext, issues: readonly ValidationIssue[]): Html {
  const projectId = context.params['projectId'] ?? '';
  const values = context.fields;
  const maxLength = context.deps.config.maxHtmlBytes;
  return html`
    <div class="form-narrow">
      ${errorSummary(issues)}
      <form method="post" action="/projects/${projectId}/crawler-policy" novalidate>
        ${csrfField(context.csrfToken)}
        ${textField({
          name: 'label',
          label: 'Check label',
          value: valueOf(values, 'label'),
          issues,
          required: true,
          maxLength: 200,
          help: 'For example “robots.txt after the redesign”. A local label only.',
        })}
        ${textField({
          name: 'siteUrl',
          label: 'Site address',
          value: valueOf(values, 'siteUrl'),
          issues,
          required: true,
          type: 'url',
          maxLength: 2048,
          help: 'The site these files belong to, such as https://example.com/. Aporia does not contact it.',
        })}
        ${textareaField({
          name: 'robotsText',
          label: 'robots.txt text',
          value: valueOf(values, 'robotsText'),
          issues,
          rows: 10,
          maxLength,
          help: 'Open /robots.txt on the site and paste what you see. Supply this, the sitemap, or both.',
        })}
        ${textareaField({
          name: 'sitemapText',
          label: 'Sitemap XML',
          value: valueOf(values, 'sitemapText'),
          issues,
          rows: 8,
          maxLength,
        })}
        ${textareaField({
          name: 'paths',
          label: 'Pages to check (optional)',
          value: valueOf(values, 'paths'),
          issues,
          rows: 4,
          help: `One path or address per line, up to ${String(MAX_POLICY_PATHS)}. The home page is always checked.`,
        })}
        <div class="form-actions">
          ${submitButton('Check crawler policy')}
          <a class="button button-secondary" href="/projects/${projectId}/crawler-policy">Cancel</a>
        </div>
      </form>
    </div>
  `;
}

function matrix(analysis: SitePolicyAnalysis): Html {
  if (analysis.crawlers.length === 0) {
    return html`<p class="muted">
      No robots.txt text was supplied, so crawler rules were not checked. That does not mean every
      crawler is allowed.
    </p>`;
  }
  return html`
    ${CRAWLER_PURPOSES.map((purpose) => {
      const rows = analysis.crawlers.filter((row) => row.purpose === purpose);
      return html`
        <h3>${CRAWLER_PURPOSE_LABELS[purpose]}</h3>
        <div
          class="table-wrap"
          tabindex="0"
          role="region"
          aria-label="${CRAWLER_PURPOSE_LABELS[purpose]} crawlers"
        >
          <table>
            <caption class="visually-hidden">
              Decision per page for crawlers used for
              ${CRAWLER_PURPOSE_LABELS[purpose].toLowerCase()}
            </caption>
            <thead>
              <tr>
                <th scope="col">Crawler</th>
                ${analysis.paths.map((path) => html`<th scope="col" class="mono">${path}</th>`)}
              </tr>
            </thead>
            <tbody>
              ${rows.map(
                (row) => html`
                  <tr>
                    <th scope="row">
                      ${row.token}
                      <div class="small muted">
                        ${externalLink(`${row.vendor} documentation`, row.sourceUrl)}
                      </div>
                      ${row.robotsCaveat === null ? '' : html`<div class="small">${row.robotsCaveat}</div>`}
                    </th>
                    ${row.decisions.map(
                      (decision) => html`
                        <td>
                          ${statusBadge(decision.allowed ? 'Allowed' : 'Disallowed', decision.allowed ? 'good' : 'warn')}
                          <div class="small muted">
                            ${
                              decision.rule === null
                                ? 'No matching rule'
                                : html`Line ${decision.line}:
                                    <span class="mono">${decision.rule}</span>`
                            }${decision.groupMatch === 'WILDCARD' ? ' (from the * group)' : ''}
                          </div>
                        </td>
                      `,
                    )}
                  </tr>
                `,
              )}
            </tbody>
          </table>
        </div>
      `;
    })}
    <p class="small muted">
      Vendor pages read on ${CRAWLER_CATALOGUE_CHECKED_ON}. ${CRAWLER_CATALOGUE_NOTE}
    </p>
  `;
}

function auditBody(projectId: string, audit: SitePolicyAuditRecord): Html {
  const analysis = audit.analysis as unknown as SitePolicyAnalysis;
  return html`
    ${pageHeader(
      audit.label,
      `Crawler-policy check · ${audit.siteUrl} · ${formatDateTime(audit.auditedAt)}`,
      html`<a class="button" href="/projects/${projectId}/crawler-policy">All checks</a>
        <a class="button" href="/projects/${projectId}/crawler-policy/${audit.id}/export.json"
          >Download check JSON</a
        >`,
    )}
    <div class="notice" role="note">
      This describes the text you supplied. Nothing was fetched, so it may differ from what the site
      serves now. “Allowed” means a crawler is not asked to stay away; it does not mean a page is
      crawled, indexed or cited.
    </div>
    <h2>Findings</h2>
    ${
      analysis.findings.length === 0
        ? html`<p class="muted">No findings for the supplied text and pages.</p>`
        : html`<div class="stack">
            ${analysis.findings.map(
              (finding) => html`
                <section
                  class="finding finding-${finding.severity === 'BLOCKING' ? 'blocking' : finding.severity === 'LIKELY_DISCOVERABILITY_ISSUE' ? 'likely' : 'other'}"
                >
                  <h3>
                    ${finding.title}
                    ${statusBadge(FINDING_SEVERITY_LABELS[finding.severity], finding.severity === 'LIKELY_DISCOVERABILITY_ISSUE' ? 'warn' : 'neutral')}
                  </h3>
                  <p>${finding.observation}</p>
                  <p class="small muted">${finding.rationale}</p>
                  <p><strong>Suggested action:</strong> ${finding.recommendation}</p>
                  <p class="small muted">Locator: ${finding.locator} · code: ${finding.code}</p>
                </section>
              `,
            )}
          </div>`
    }
    <h2>Crawler decisions</h2>
    ${matrix(analysis)}
    <h2>Supplied files</h2>
    <dl class="definition-list">
      ${definitionRow(
        'robots.txt',
        analysis.robots === null
          ? html`Not supplied`
          : html`${analysis.robots.groupCount} group(s), ${analysis.robots.ruleCount} rule(s),
              ${analysis.robots.byteLength} bytes
              <div class="small mono">SHA-256 ${analysis.robots.contentHash}</div>`,
      )}
      ${definitionRow(
        'Sitemap',
        analysis.sitemap === null
          ? html`Not supplied`
          : html`${analysis.sitemap.kind === 'URLSET' ? 'List of pages' : analysis.sitemap.kind === 'SITEMAP_INDEX' ? 'Index of other sitemaps' : 'Not recognised'},
              ${analysis.sitemap.entryCount} readable entries, ${analysis.sitemap.byteLength} bytes
              <div class="small mono">SHA-256 ${analysis.sitemap.contentHash}</div>`,
      )}
      ${definitionRow('Methodology', html`${audit.methodologyVersion}, ${analysis.crawlerCatalogueVersion}`)}
    </dl>
    ${
      audit.robotsText === null
        ? ''
        : html`<details>
            <summary>Show the robots.txt text with line numbers</summary>
            <ol class="source-lines mono">
              ${audit.robotsText.split(/\r\n|\r|\n/).map((line) => html`<li>${line}</li>`)}
            </ol>
          </details>`
    }
    <h2>Checks not performed</h2>
    <ul class="unavailable-list">
      ${analysis.unavailableChecks.map((check) => html`<li><strong>${check.label}</strong>: ${check.reason}</li>`)}
    </ul>
  `;
}

function requireAudit(context: RequestContext): SitePolicyAuditRecord {
  const audit = getSitePolicyAudit(
    context.deps.db,
    context.params['projectId'] ?? '',
    context.params['policyId'] ?? '',
  );
  if (audit === null) {
    throw new AppError('NOT_FOUND', 'Crawler-policy check not found.');
  }
  return audit;
}

export const sitePolicyRoutes: RouteDefinition[] = [
  {
    method: 'GET',
    path: '/projects/:projectId/crawler-policy',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const project = getProjectOrThrow(context.deps.db, projectId);
      const audits = listSitePolicyAudits(context.deps.db, projectId);
      const action = html`<a
        class="button button-primary"
        href="/projects/${projectId}/crawler-policy/new"
        >Check crawler policy</a
      >`;
      const body = html`
        ${pageHeader(
          'Crawler policy',
          'See what a site’s robots.txt and sitemap ask of search, training and user-requested crawlers. You paste the files; nothing is fetched.',
          action,
        )}
        ${
          audits.length === 0
            ? emptyState(
                'No crawler-policy checks yet',
                'Open /robots.txt on the site, copy the text, and check it here.',
                action,
              )
            : html`
                <div
                  class="table-wrap"
                  tabindex="0"
                  role="region"
                  aria-label="Crawler-policy checks in ${project.project.name}"
                >
                  <table>
                    <caption>
                      Crawler-policy checks in ${project.project.name}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Label</th>
                        <th scope="col">Site</th>
                        <th scope="col">Supplied</th>
                        <th scope="col">Findings</th>
                        <th scope="col">Checked</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${audits.map(
                        (audit) => html`
                          <tr>
                            <td>
                              <a href="/projects/${projectId}/crawler-policy/${audit.id}"
                                >${audit.label}</a
                              >
                            </td>
                            <td class="mono">${audit.siteUrl}</td>
                            <td>
                              ${[audit.hasRobots ? 'robots.txt' : null, audit.hasSitemap ? 'sitemap' : null].filter((value) => value !== null).join(' and ')}
                            </td>
                            <td>${audit.findingCount}</td>
                            <td>${formatDateTime(audit.auditedAt)}</td>
                          </tr>
                        `,
                      )}
                    </tbody>
                  </table>
                </div>
              `
        }
      `;
      return htmlResponse(
        page('Crawler policy', body, projectId, context.url.searchParams.get('notice')),
      );
    },
  },
  {
    method: 'GET',
    path: '/projects/:projectId/crawler-policy/new',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const detail = getProjectOrThrow(context.deps.db, projectId);
      const fields = new Map([['siteUrl', detail.project.primaryDomain ?? '']]);
      const body = html`
        ${pageHeader('Check crawler policy', 'A local reading of exactly the text you supply.')}
        ${policyForm({ ...context, fields }, [])}
      `;
      return htmlResponse(page('Check crawler policy', body, projectId));
    },
  },
  {
    method: 'POST',
    path: '/projects/:projectId/crawler-policy',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      getProjectOrThrow(context.deps.db, projectId);
      const issues: ValidationIssue[] = [];
      const label = requiredText(context.fields.get('label'), 'label', { max: 200 });
      const siteUrl = httpUrl(context.fields.get('siteUrl'), 'siteUrl');
      for (const result of [label, siteUrl]) {
        if (!result.ok) {
          issues.push(...result.issues);
        }
      }
      const supplied = (name: string): string | null => {
        const value = context.fields.get(name) ?? '';
        return value.trim() === '' ? null : value;
      };
      const robotsText = supplied('robotsText');
      const sitemapText = supplied('sitemapText');
      if (robotsText === null && sitemapText === null) {
        issues.push({
          field: 'robotsText',
          message: 'Paste the robots.txt text, a sitemap, or both.',
        });
      }
      const limit = context.deps.config.maxHtmlBytes;
      for (const [field, text] of [
        ['robotsText', robotsText],
        ['sitemapText', sitemapText],
      ] as const) {
        if (text !== null && Buffer.byteLength(text, 'utf8') > limit) {
          issues.push({ field, message: `Use ${String(limit)} bytes or fewer.` });
        }
      }
      const paths = (context.fields.get('paths') ?? '')
        .split(/\r\n|\r|\n/)
        .map((line) => line.trim())
        .filter((line) => line !== '');
      if (paths.length > MAX_POLICY_PATHS) {
        issues.push({
          field: 'paths',
          message: `Check ${String(MAX_POLICY_PATHS)} pages or fewer at once.`,
        });
      } else if (siteUrl.ok) {
        const outside = paths.filter((path) => policyPath(path, siteUrl.value) === null);
        if (outside.length > 0) {
          issues.push({
            field: 'paths',
            message: `Not on this site: ${outside.slice(0, 3).join(', ').slice(0, 300)}.`,
          });
        }
      }
      if (issues.length > 0 || !label.ok || !siteUrl.ok) {
        const body = html`
          ${pageHeader('Check crawler policy', 'Correct the highlighted fields and submit again.')}
          ${policyForm(context, issues)}
        `;
        return htmlResponse(page('Check crawler policy', body, projectId), 422);
      }
      const analysis = analyzeSitePolicy({
        siteUrl: siteUrl.value,
        robotsText,
        sitemapText,
        paths,
        now: context.now,
      });
      const audit = createSitePolicyAudit(
        context.deps.db,
        projectId,
        {
          label: label.value,
          siteUrl: siteUrl.value,
          robotsText,
          sitemapText,
          auditedAt: context.now,
          methodologyVersion: analysis.version,
          analysis: analysis as unknown as Record<string, unknown>,
        },
        writeContext(context),
      );
      return redirectWithNotice(
        `/projects/${projectId}/crawler-policy/${audit.id}`,
        'site-policy-created',
      );
    },
  },
  {
    method: 'GET',
    path: '/projects/:projectId/crawler-policy/:policyId',
    handler: (context) => {
      const audit = requireAudit(context);
      return htmlResponse(
        page(
          audit.label,
          auditBody(audit.projectId, audit),
          audit.projectId,
          context.url.searchParams.get('notice'),
        ),
      );
    },
  },
  {
    method: 'GET',
    path: '/projects/:projectId/crawler-policy/:policyId/export.json',
    handler: (context) => {
      const audit = requireAudit(context);
      appendAuditEvent(context.deps.db, {
        projectId: audit.projectId,
        actor: context.deps.config.operator,
        action: 'site_policy_audit.exported',
        entityType: 'site_policy_audit',
        entityId: audit.id,
        details: { format: 'json' },
        at: context.now,
      });
      return jsonResponse(audit, 200, `aporia-crawler-policy-${audit.id}.json`);
    },
  },
];

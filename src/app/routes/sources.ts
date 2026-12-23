import { isUnresolvedDispute } from '../../core/disputes.ts';
import { listDisputes } from '../../persistence/repositories/disputes.ts';
import { parseReviewInterval, REVIEW_INTERVALS, sourceStanding } from '../../core/sourceReview.ts';
import { latestSourceChecks } from '../../persistence/repositories/sourceChecks.ts';
import { sourceCheckBadge } from '../views/sourceReview.ts';
import { newDisputePath } from '../views/disputes.ts';
import { validateSourceInput } from '../../core/inputs.ts';
import {
  SOURCE_ACCESS_ROUTES,
  SOURCE_ACCESS_ROUTE_LABELS,
  SOURCE_INDEPENDENCE,
  SOURCE_INDEPENDENCE_LABELS,
  SOURCE_TYPES,
  SOURCE_TYPE_LABELS,
} from '../../core/vocabulary.ts';
import type { ValidationIssue } from '../../core/validation.ts';
import { listSources, createSource } from '../../persistence/repositories/evidence.ts';
import { getProjectOrThrow } from '../../persistence/repositories/projects.ts';
import { dateTimeLocalValue, normalizeDateTimeInput } from '../forms.ts';
import { htmlResponse, redirectWithNotice } from '../http/responses.ts';
import { writeContext, type RouteDefinition } from '../http/types.ts';
import {
  csrfField,
  dateField,
  dateTimeField,
  emptyState,
  errorSummary,
  externalUrl,
  formatDateTime,
  pageHeader,
  selectField,
  statusBadge,
  submitButton,
  textField,
  textareaField,
  valueOf,
  type Values,
} from '../views/components.ts';
import { html, type Html } from '../views/html.ts';
import { layout, projectNav } from '../views/layout.ts';

function sourceFields(options: {
  context: { now: string; deps: { config: { operator: string } } };
  values: Values;
  issues: readonly ValidationIssue[];
}): Html {
  return html`
    ${textField({
      name: 'title',
      label: 'Source title',
      value: valueOf(options.values, 'title'),
      issues: options.issues,
      required: true,
      maxLength: 300,
      help: 'A short local label, for example “Release 1.0 archive” or “Independent review”.',
    })}
    ${textField({
      name: 'canonicalUri',
      label: 'Canonical URL (optional)',
      value: valueOf(options.values, 'canonicalUri'),
      issues: options.issues,
      type: 'url',
      maxLength: 2048,
      help: 'A URL for the source. Aporia does not fetch or resolve it locally.',
    })}
    ${textField({
      name: 'publisher',
      label: 'Publisher (optional)',
      value: valueOf(options.values, 'publisher'),
      issues: options.issues,
      maxLength: 200,
    })}
    ${textField({
      name: 'author',
      label: 'Author (optional)',
      value: valueOf(options.values, 'author'),
      issues: options.issues,
      maxLength: 200,
    })}
    ${selectField({
      name: 'sourceType',
      label: 'Source type',
      value: valueOf(options.values, 'sourceType', 'PRIMARY_ARTIFACT'),
      issues: options.issues,
      required: true,
      options: SOURCE_TYPES.map((type) => ({ value: type, label: SOURCE_TYPE_LABELS[type] })),
    })}
    ${selectField({
      name: 'accessRoute',
      label: 'Access route',
      value: valueOf(options.values, 'accessRoute', 'MANUAL_ENTRY'),
      issues: options.issues,
      required: true,
      options: SOURCE_ACCESS_ROUTES.map((route) => ({
        value: route,
        label: SOURCE_ACCESS_ROUTE_LABELS[route],
      })),
    })}
    ${dateTimeField({
      name: 'retrievedAt',
      label: 'Retrieved at',
      value: valueOf(options.values, 'retrievedAt', dateTimeLocalValue(options.context.now)),
      issues: options.issues,
      required: true,
    })}
    ${dateField({
      name: 'publicationDate',
      label: 'Publication date (optional)',
      value: valueOf(options.values, 'publicationDate'),
      issues: options.issues,
    })}
    ${textField({
      name: 'language',
      label: 'Language tag',
      value: valueOf(options.values, 'language', 'en'),
      issues: options.issues,
      required: true,
      maxLength: 35,
    })}
    ${selectField({
      name: 'independence',
      label: 'Independence assessment',
      value: valueOf(options.values, 'independence', 'UNKNOWN'),
      issues: options.issues,
      required: true,
      options: SOURCE_INDEPENDENCE.map((value) => ({
        value,
        label: SOURCE_INDEPENDENCE_LABELS[value],
      })),
      help: 'Independence is a reviewer-recorded judgment, not verification of the source or its credibility. “Recorded as independent” means you recorded it; Aporia did not check it. Unknown is not independent.',
    })}
    ${textareaField({
      name: 'notes',
      label: 'Source notes (optional)',
      value: valueOf(options.values, 'notes'),
      issues: options.issues,
      rows: 3,
      maxLength: 4000,
      help: 'Access limitations, conflicts of interest, or licensing notes.',
    })}
  `;
}

export const sourceRoutes: RouteDefinition[] = [
  {
    method: 'GET',
    path: '/projects/:projectId/sources',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const detail = getProjectOrThrow(context.deps.db, projectId);
      const allSources = listSources(context.deps.db, projectId);
      const checks = latestSourceChecks(context.deps.db, projectId);
      const intervalDays = parseReviewInterval(context.url.searchParams.get('days'));
      const standings = new Map(
        allSources.map((source) => [
          source.id,
          sourceStanding({
            retrievedAt: source.retrievedAt,
            latestCheck: checks.get(source.id) ?? null,
            now: context.now,
            intervalDays,
          }),
        ]),
      );
      const toReview = allSources.filter((source) => {
        const standing = standings.get(source.id);
        return standing?.due === true || standing?.needsAttention === true;
      });
      const dueOnly = context.url.searchParams.get('review') === 'due';
      const sources = dueOnly ? toReview : allSources;
      const disputed = new Set(
        listDisputes(context.deps.db, projectId)
          .filter((entry) => entry.subjectType === 'SOURCE' && isUnresolvedDispute(entry.status))
          .map((entry) => entry.subjectId),
      );
      const body = html`
        ${pageHeader(
          'Sources',
          'Recorded source descriptors. A source type, URL, and independence label are reviewer records — not proof of truth, credibility, or independent verification.',
          html`<a class="button button-primary" href="/projects/${projectId}/sources/new"
            >Add source</a
          >`,
        )}
        ${
          allSources.length === 0
            ? emptyState(
                'No sources recorded',
                'Add the primary artifact, official record, independent report, or other material you actually inspected.',
                html`<a class="button button-primary" href="/projects/${projectId}/sources/new"
                  >Add the first source</a
                >`,
              )
            : html`
                <form class="filter-form" method="get" action="/projects/${projectId}/sources">
                  ${selectField({
                    name: 'review',
                    label: 'Show',
                    value: dueOnly ? 'due' : 'all',
                    options: [
                      { value: 'all', label: 'All sources' },
                      { value: 'due', label: 'Due another look' },
                    ],
                  })}
                  ${selectField({
                    name: 'days',
                    label: 'Due after',
                    value: String(intervalDays),
                    options: REVIEW_INTERVALS.map((days) => ({
                      value: String(days),
                      label: `${String(days)} days`,
                    })),
                  })}
                  ${submitButton('Show', 'secondary')}
                </form>
                <p>
                  ${toReview.length} of ${allSources.length} not looked at for ${intervalDays} days,
                  or changed when last checked.
                </p>
                <div
                  class="table-wrap"
                  tabindex="0"
                  role="region"
                  aria-label="Sources in ${detail.project.name}"
                >
                  <table>
                    <caption>
                      Sources in ${detail.project.name}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Title</th>
                        <th scope="col">Type (recorded)</th>
                        <th scope="col">Independence (recorded)</th>
                        <th scope="col">Last looked at</th>
                        <th scope="col">Link</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${sources.map(
                        (source) => html`
                          <tr>
                            <td>
                              <a href="/projects/${projectId}/sources/${source.id}"
                                ><strong>${source.title}</strong></a
                              >
                              ${
                                source.publisher === null && source.author === null
                                  ? ''
                                  : html`<div class="small muted">
                                      ${[source.author, source.publisher].filter((value) => value !== null).join(' · ')}
                                    </div>`
                              }
                              ${source.notes === null ? '' : html`<div class="small muted">${source.notes}</div>`}
                              <div class="small">
                                ${
                                  disputed.has(source.id)
                                    ? html`${statusBadge('Disputed', 'warn')}
                                        <a href="/projects/${projectId}/disputes">See disputes</a>`
                                    : html`<a
                                        href="${newDisputePath(projectId, 'SOURCE', source.id)}"
                                        >Dispute<span class="visually-hidden">
                                          the source ${source.title}</span
                                        ></a
                                      >`
                                }
                              </div>
                            </td>
                            <td>${SOURCE_TYPE_LABELS[source.sourceType]}</td>
                            <td>${SOURCE_INDEPENDENCE_LABELS[source.independence]}</td>
                            <td>
                              ${formatDateTime(standings.get(source.id)?.lastSeenAt ?? source.retrievedAt)}
                              ${
                                checks.has(source.id)
                                  ? html`<div>
                                      ${sourceCheckBadge(checks.get(source.id)?.outcome ?? 'INCONCLUSIVE')}
                                    </div>`
                                  : ''
                              }
                            </td>
                            <td>${externalUrl(source.canonicalUri)}</td>
                          </tr>
                        `,
                      )}
                    </tbody>
                  </table>
                </div>
                <p class="small muted">
                  The time is when somebody recorded looking at the source. Aporia did not fetch it.
                  Independence and source type are reviewer records, not verified properties; a
                  source recorded as independent has not been checked by Aporia.
                </p>
              `
        }
      `;
      return htmlResponse(
        layout({
          title: 'Sources',
          body,
          notice: context.url.searchParams.get('notice'),
          navigation: projectNav({ projectId, current: 'sources' }),
        }),
      );
    },
  },
  {
    method: 'GET',
    path: '/projects/:projectId/sources/new',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      getProjectOrThrow(context.deps.db, projectId);
      // A cited page can hand its address over, so the operator checks it instead of retyping it.
      const values = new Map(
        ['title', 'canonicalUri'].flatMap((name) => {
          const value = context.url.searchParams.get(name);
          return value === null ? [] : [[name, value.slice(0, 2048)] as const];
        }),
      );
      const body = html`
        ${pageHeader(
          'Add source',
          'Describe the material you inspected. Add evidence excerpts and relationship classifications from the claim page.',
          html`<a class="button" href="/projects/${projectId}/sources">Back to sources</a>`,
        )}
        <div class="form-narrow">
          <form method="post" action="/projects/${projectId}/sources" novalidate>
            ${csrfField(context.csrfToken)} ${sourceFields({ context, values, issues: [] })}
            <div class="form-actions">
              ${submitButton('Record source')}
              <a class="button button-secondary" href="/projects/${projectId}/sources">Cancel</a>
            </div>
          </form>
        </div>
      `;
      return htmlResponse(
        layout({
          title: 'Add source',
          body,
          navigation: projectNav({ projectId, current: 'sources' }),
        }),
      );
    },
  },
  {
    method: 'POST',
    path: '/projects/:projectId/sources',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const raw = Object.fromEntries(context.fields.entries()) as Record<string, unknown>;
      raw['retrievedAt'] = normalizeDateTimeInput(context.fields.get('retrievedAt'));
      const result = validateSourceInput(raw);
      getProjectOrThrow(context.deps.db, projectId);
      if (!result.ok) {
        const body = html`
          ${pageHeader('Add source', 'Correct the highlighted fields and submit again.')}
          ${errorSummary(result.issues)}
          <div class="form-narrow">
            <form method="post" action="/projects/${projectId}/sources" novalidate>
              ${csrfField(context.csrfToken)}
              ${sourceFields({ context, values: context.fields, issues: result.issues })}
              <div class="form-actions">${submitButton('Record source')}</div>
            </form>
          </div>
        `;
        return htmlResponse(
          layout({
            title: 'Add source',
            body,
            navigation: projectNav({ projectId, current: 'sources' }),
          }),
          422,
        );
      }
      createSource(context.deps.db, projectId, result.value, writeContext(context));
      return redirectWithNotice(`/projects/${projectId}/sources`, 'source-created');
    },
  },
];

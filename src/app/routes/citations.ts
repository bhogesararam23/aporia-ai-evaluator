import {
  CITATION_LINK_BASES,
  CITATION_LINK_BASIS_LABELS,
  citationHost,
  citationIdentity,
  groupCitations,
  suggestSources,
  type CitedPage,
} from '../../core/citationSources.ts';
import {
  enumValue,
  optionalText,
  requiredText,
  type ValidationIssue,
} from '../../core/validation.ts';
import { AppError } from '../../errors.ts';
import {
  linkCitationsToSource,
  listProjectCitations,
  withdrawCitationSourceLink,
  type ProjectCitation,
} from '../../persistence/repositories/citationSources.ts';
import { listSources } from '../../persistence/repositories/evidence.ts';
import { getProjectOrThrow } from '../../persistence/repositories/projects.ts';
import { htmlResponse, redirectWithNotice } from '../http/responses.ts';
import { writeContext, type RequestContext, type RouteDefinition } from '../http/types.ts';
import {
  csrfField,
  emptyState,
  errorSummary,
  externalUrl,
  formatDateTime,
  pageHeader,
  plural,
  selectField,
  statusBadge,
  submitButton,
  textareaField,
  textField,
  valueOf,
} from '../views/components.ts';
import { html, type Html } from '../views/html.ts';
import { layout, projectNav } from '../views/layout.ts';

function page(title: string, body: Html, projectId: string, notice: string | null = null): Html {
  return layout({
    title,
    body,
    notice,
    navigation: projectNav({ projectId, current: 'citations' }),
  });
}

function linkState(group: CitedPage<ProjectCitation>): { label: string; tone: string } {
  const linked = group.citations.filter((entry) => entry.linkId !== null).length;
  return linked === 0
    ? { label: 'Not linked', tone: 'warn' }
    : linked === group.citations.length
      ? { label: 'Linked', tone: 'good' }
      : { label: 'Partly linked', tone: 'warn' };
}

function hostTable(citations: readonly ProjectCitation[]): Html {
  const hosts = new Map<string, { citations: number; pages: Set<string>; answers: Set<string> }>();
  for (const citation of citations) {
    const host = citationHost(citation.url) ?? 'Unusable address';
    const entry = hosts.get(host) ?? { citations: 0, pages: new Set(), answers: new Set() };
    entry.citations += 1;
    entry.pages.add(citationIdentity(citation.url) ?? citation.url);
    entry.answers.add(citation.observationId);
    hosts.set(host, entry);
  }
  const rows = [...hosts.entries()].sort(
    (left, right) => right[1].citations - left[1].citations || (left[0] < right[0] ? -1 : 1),
  );
  return html`
    <h2>Cited sites</h2>
    <div
      class="table-wrap"
      tabindex="0"
      role="region"
      aria-label="How often each site was cited in the captured answers"
    >
      <table>
        <caption>
          How often each site was cited in the captured answers
        </caption>
        <thead>
          <tr>
            <th scope="col">Site</th>
            <th scope="col">Citations</th>
            <th scope="col">Different pages</th>
            <th scope="col">Answers</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(
            ([host, entry]) => html`
              <tr>
                <th scope="row" class="mono">${host}</th>
                <td>${entry.citations}</td>
                <td>${entry.pages.size}</td>
                <td>${entry.answers.size}</td>
              </tr>
            `,
          )}
        </tbody>
      </table>
    </div>
    <p class="small muted">
      A count describes these captures only. Being cited often does not make a site reliable, and
      these counts are not part of any metric.
    </p>
  `;
}

/** The cited page a citation belongs to, with every other citation of the same address. */
function requirePage(context: RequestContext): CitedPage<ProjectCitation> {
  const projectId = context.params['projectId'] ?? '';
  const citationId = context.params['citationId'] ?? '';
  const group = groupCitations(listProjectCitations(context.deps.db, projectId)).find((entry) =>
    entry.citations.some((citation) => citation.id === citationId),
  );
  if (group === undefined) {
    throw new AppError('NOT_FOUND', 'Citation not found.');
  }
  return group;
}

function citedPageBody(
  context: RequestContext,
  group: CitedPage<ProjectCitation>,
  issues: readonly ValidationIssue[],
): Html {
  const projectId = context.params['projectId'] ?? '';
  const citationId = context.params['citationId'] ?? '';
  const path = `/projects/${projectId}/citations/${citationId}`;
  const unlinked = group.citations.filter((entry) => entry.linkId === null);
  const sources = listSources(context.deps.db, projectId);
  const suggestions = suggestSources(group.citations[0]?.url ?? '', sources);
  const best = suggestions.find((entry) => entry.strength === 'SAME_DOCUMENT');
  const suggested = new Set(suggestions.map((entry) => entry.source.id));
  const ordered = [
    ...suggestions.map((entry) => ({
      value: entry.source.id,
      label: `${entry.source.title} (${entry.strength === 'SAME_DOCUMENT' ? 'same address' : 'same site'})`,
    })),
    ...sources
      .filter((source) => !suggested.has(source.id))
      .map((source) => ({ value: source.id, label: source.title })),
  ];
  const title = group.citations.find((entry) => entry.title !== null)?.title ?? '';
  const newSource = new URLSearchParams({ title, canonicalUri: group.identity });
  return html`
    ${pageHeader(
      'Cited page',
      `${plural(group.citations.length, 'citation')} of one address.`,
      html`<a class="button" href="/projects/${projectId}/citations">All cited pages</a>`,
    )}
    ${errorSummary(issues)}
    <p class="mono">${externalUrl(group.host === null ? null : group.identity, group.identity)}</p>
    <h2>Where it was cited</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Citations of this page">
      <table>
        <caption>
          Citations of this page
        </caption>
        <thead>
          <tr>
            <th scope="col">Query</th>
            <th scope="col">Run</th>
            <th scope="col">Captured</th>
            <th scope="col">Address as shown</th>
            <th scope="col">Recorded source</th>
          </tr>
        </thead>
        <tbody>
          ${group.citations.map(
            (citation) => html`
              <tr>
                <td>${citation.queryText}</td>
                <td>
                  <a href="/projects/${projectId}/runs/${citation.runId}">${citation.runName}</a>
                  <div class="small muted">${citation.providerLabel}</div>
                </td>
                <td>${formatDateTime(citation.capturedAt)}</td>
                <td class="mono small">${citation.url}</td>
                <td>
                  ${
                    citation.linkId === null
                      ? html`<span class="muted">Not linked</span>`
                      : html`${citation.sourceTitle}
                          <details>
                            <summary>Withdraw this link</summary>
                            <form
                              method="post"
                              action="${path}/links/${citation.linkId}/withdraw"
                              novalidate
                            >
                              ${csrfField(context.csrfToken)}
                              ${textField({
                                name: 'reason',
                                scope: citation.linkId,
                                label: 'Reason',
                                required: true,
                                maxLength: 1000,
                              })}
                              ${submitButton('Withdraw link', 'secondary')}
                            </form>
                          </details>`
                  }
                </td>
              </tr>
            `,
          )}
        </tbody>
      </table>
    </div>
    ${
      unlinked.length === 0
        ? html`<p>Every citation of this page is linked.</p>`
        : html`
            <h2>Link to a recorded source</h2>
            <p>
              This applies to ${plural(unlinked.length, 'unlinked citation')} above. A link says
              which source the page is. It does not say the page supports the answer; record that on
              the statement.
            </p>
            ${
              sources.length === 0
                ? emptyState('No sources recorded', 'Record this page as a source first.')
                : html`
                    <form class="form-narrow" method="post" action="${path}/link" novalidate>
                      ${csrfField(context.csrfToken)}
                      ${selectField({
                        name: 'sourceId',
                        label: 'Source',
                        value: valueOf(context.fields, 'sourceId', best?.source.id ?? ''),
                        options: ordered,
                        includeBlank: 'Choose a source',
                        issues,
                        required: true,
                        help:
                          best === undefined
                            ? 'No recorded source has this address.'
                            : 'A source with the same address is preselected. Check it is the same edition.',
                      })}
                      ${selectField({
                        name: 'basis',
                        label: 'Why they are the same',
                        value: valueOf(
                          context.fields,
                          'basis',
                          best === undefined ? 'REVIEWER_JUDGEMENT' : 'SAME_DOCUMENT',
                        ),
                        options: CITATION_LINK_BASES.map((basis) => ({
                          value: basis,
                          label: CITATION_LINK_BASIS_LABELS[basis],
                        })),
                        issues,
                        required: true,
                      })}
                      ${textareaField({
                        name: 'note',
                        label: 'Note',
                        value: valueOf(context.fields, 'note'),
                        issues,
                        rows: 3,
                        maxLength: 2000,
                        help: 'Required when it is your judgement rather than a matching address.',
                      })}
                      <div class="form-actions">${submitButton('Link citations')}</div>
                    </form>
                  `
            }
            ${
              group.host === null
                ? ''
                : html`<p>
                    <a href="/projects/${projectId}/sources/new?${newSource.toString()}"
                      >Record this page as a new source</a
                    >
                  </p>`
            }
          `
    }
  `;
}

export const citationRoutes: RouteDefinition[] = [
  {
    method: 'GET',
    path: '/projects/:projectId/citations',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      getProjectOrThrow(context.deps.db, projectId);
      const citations = listProjectCitations(context.deps.db, projectId);
      const groups = groupCitations(citations);
      const onlyUnlinked = context.url.searchParams.get('show') === 'unlinked';
      const isOpen = (group: CitedPage<ProjectCitation>): boolean =>
        group.citations.some((entry) => entry.linkId === null);
      const open = groups.filter(isOpen).length;
      const shown = onlyUnlinked ? groups.filter(isOpen) : groups;
      const body = html`
        ${pageHeader(
          'Cited pages',
          'Pages the captured answers cited, and which of them you have recorded as sources. Voided citations and cancelled runs are left out.',
        )}
        ${
          groups.length === 0
            ? emptyState(
                'No citations captured yet',
                'Add the citations an answer showed when you record it in a run.',
              )
            : html`
                <p>
                  ${plural(citations.length, 'citation')} of ${plural(groups.length, 'page')};
                  ${plural(open, 'page')} not fully linked to a source.
                  ${
                    onlyUnlinked
                      ? html`<a href="/projects/${projectId}/citations">Show all</a>`
                      : html`<a href="/projects/${projectId}/citations?show=unlinked"
                          >Show only those</a
                        >`
                  }
                </p>
                ${
                  shown.length === 0
                    ? html`<p>Every cited page is linked to a source.</p>`
                    : html`<div
                        class="table-wrap"
                        tabindex="0"
                        role="region"
                        aria-label="Cited pages, most cited first"
                      >
                        <table>
                          <caption>
                            Cited pages, most cited first
                          </caption>
                          <thead>
                            <tr>
                              <th scope="col">Page</th>
                              <th scope="col">Citations</th>
                              <th scope="col">Source link</th>
                              <th scope="col">Recorded source</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${shown.map((group) => {
                              const state = linkState(group);
                              const titles = [
                                ...new Set(
                                  group.citations.flatMap((entry) =>
                                    entry.sourceTitle === null ? [] : [entry.sourceTitle],
                                  ),
                                ),
                              ];
                              return html`
                                <tr>
                                  <td class="mono">
                                    <a
                                      href="/projects/${projectId}/citations/${group.citations[0]?.id ?? ''}"
                                      >${group.identity}</a
                                    >
                                  </td>
                                  <td>${group.citations.length}</td>
                                  <td>${statusBadge(state.label, state.tone)}</td>
                                  <td>${titles.length === 0 ? '—' : titles.join(', ')}</td>
                                </tr>
                              `;
                            })}
                          </tbody>
                        </table>
                      </div>`
                }
                ${hostTable(citations)}
              `
        }
      `;
      return htmlResponse(
        page('Cited pages', body, projectId, context.url.searchParams.get('notice')),
      );
    },
  },
  {
    method: 'GET',
    path: '/projects/:projectId/citations/:citationId',
    handler: (context) =>
      htmlResponse(
        page(
          'Cited page',
          citedPageBody(context, requirePage(context), []),
          context.params['projectId'] ?? '',
          context.url.searchParams.get('notice'),
        ),
      ),
  },
  {
    method: 'POST',
    path: '/projects/:projectId/citations/:citationId/link',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const group = requirePage(context);
      const issues: ValidationIssue[] = [];
      const sourceId = requiredText(context.fields.get('sourceId'), 'sourceId', { max: 100 });
      const basis = enumValue(context.fields.get('basis'), 'basis', CITATION_LINK_BASES);
      const note = optionalText(context.fields.get('note'), 'note', { max: 2000, multiline: true });
      for (const result of [sourceId, basis, note]) {
        if (!result.ok) {
          issues.push(...result.issues);
        }
      }
      const source = sourceId.ok
        ? listSources(context.deps.db, projectId).find((entry) => entry.id === sourceId.value)
        : undefined;
      if (sourceId.ok && source === undefined) {
        issues.push({ field: 'sourceId', message: 'Choose a source from this project.' });
      }
      if (basis.ok && note.ok && basis.value === 'REVIEWER_JUDGEMENT' && note.value === undefined) {
        issues.push({ field: 'note', message: 'Say why you judged them to be the same.' });
      }
      if (
        basis.ok &&
        basis.value === 'SAME_DOCUMENT' &&
        source !== undefined &&
        suggestSources(group.citations[0]?.url ?? '', [source])[0]?.strength !== 'SAME_DOCUMENT'
      ) {
        issues.push({
          field: 'basis',
          message: 'The addresses differ, so record this as your judgement and say why.',
        });
      }
      if (issues.length > 0 || !sourceId.ok || !basis.ok || !note.ok) {
        return htmlResponse(
          page('Cited page', citedPageBody(context, group, issues), projectId),
          422,
        );
      }
      const citationIds = group.citations
        .filter((entry) => entry.linkId === null)
        .map((entry) => entry.id);
      if (citationIds.length === 0) {
        throw new AppError('CONFLICT', 'Every citation of this page is already linked.');
      }
      linkCitationsToSource(
        context.deps.db,
        projectId,
        {
          citationIds,
          sourceId: sourceId.value,
          basis: basis.value,
          note: note.value ?? null,
          reviewer: context.deps.config.operator,
        },
        writeContext(context),
      );
      return redirectWithNotice(
        `/projects/${projectId}/citations/${context.params['citationId'] ?? ''}`,
        'citation-linked',
      );
    },
  },
  {
    method: 'POST',
    path: '/projects/:projectId/citations/:citationId/links/:linkId/withdraw',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const group = requirePage(context);
      const reason = requiredText(context.fields.get('reason'), 'reason', { min: 3, max: 1000 });
      if (!reason.ok) {
        return htmlResponse(
          page('Cited page', citedPageBody(context, group, reason.issues), projectId),
          422,
        );
      }
      withdrawCitationSourceLink(
        context.deps.db,
        projectId,
        context.params['linkId'] ?? '',
        reason.value,
        writeContext(context),
      );
      return redirectWithNotice(
        `/projects/${projectId}/citations/${context.params['citationId'] ?? ''}`,
        'citation-link-withdrawn',
      );
    },
  },
];

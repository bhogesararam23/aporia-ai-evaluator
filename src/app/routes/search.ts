import { SEARCH_MAX_LENGTH, type SearchExcerpt } from '../../core/textSearch.ts';
import { getProjectOrThrow } from '../../persistence/repositories/projects.ts';
import { searchProject, SEARCH_KIND_LABELS } from '../../persistence/repositories/search.ts';
import { htmlResponse } from '../http/responses.ts';
import type { RouteDefinition } from '../http/types.ts';
import { pageHeader, plural, submitButton, textField } from '../views/components.ts';
import { html, type Html } from '../views/html.ts';
import { layout, projectNav } from '../views/layout.ts';

const RESULTS_PER_KIND = 20;
const TITLE_LENGTH = 120;

function excerptText(excerpt: SearchExcerpt): Html {
  return html`${excerpt.parts.map((part) => (part.match ? html`<mark>${part.text}</mark>` : html`${part.text}`))}`;
}

function shorten(title: string): string {
  const characters = [...title];
  return characters.length <= TITLE_LENGTH
    ? title
    : `${characters.slice(0, TITLE_LENGTH).join('')}…`;
}

export const searchRoutes: RouteDefinition[] = [
  {
    method: 'GET',
    path: '/projects/:projectId/search',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const project = getProjectOrThrow(context.deps.db, projectId);
      const query = (context.url.searchParams.get('q') ?? '').slice(0, SEARCH_MAX_LENGTH).trim();
      const groups = searchProject(context.deps.db, projectId, query, RESULTS_PER_KIND);
      const total = groups.reduce((sum, group) => sum + group.total, 0);
      const body = html`
        ${pageHeader('Search', `Find words in the current records of ${project.project.name}.`)}
        <search>
          <form class="filter-form" method="get" action="/projects/${projectId}/search">
            ${textField({
              name: 'q',
              label: 'Words to find',
              value: query,
              maxLength: SEARCH_MAX_LENGTH,
              help: 'Every word must appear. Case and accents are ignored.',
            })}
            ${submitButton('Search')}
          </form>
        </search>
        ${
          query === ''
            ? ''
            : html`
                <p role="status">
                  ${total === 0 ? 'No matches' : plural(total, 'match', 'matches')} for “${query}”.
                </p>
                ${
                  total === 0
                    ? html`<p class="muted">
                        Earlier claim revisions, withdrawn answers and cancelled runs are not
                        searched.
                      </p>`
                    : ''
                }
                ${groups.map(
                  (group) => html`
                    <h2>${SEARCH_KIND_LABELS[group.kind]} (${group.total})</h2>
                    ${
                      group.total > group.results.length
                        ? html`<p class="small">
                            Showing the newest ${group.results.length}. Add a word to narrow the
                            search.
                          </p>`
                        : ''
                    }
                    <ul class="search-results">
                      ${group.results.map(
                        (result) => html`
                          <li>
                            <a href="/projects/${projectId}/${result.path}"
                              >${shorten(result.title)}</a
                            >
                            <div class="small">${excerptText(result.excerpt)}</div>
                          </li>
                        `,
                      )}
                    </ul>
                  `,
                )}
              `
        }
      `;
      return htmlResponse(
        layout({
          title: query === '' ? 'Search' : `Search: ${query}`,
          body,
          notice: null,
          navigation: projectNav({ projectId, current: 'search' }),
        }),
      );
    },
  },
];

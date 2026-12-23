import type { DatabaseSync } from 'node:sqlite';
import { comparabilityReasons } from '../../core/runComparison.ts';
import { listEarlierRuns, type RunDetail } from '../../persistence/repositories/runs.ts';
import { formatDate } from './components.ts';
import { html, type Html } from './html.ts';

/**
 * Whether this run can be read beside an earlier one, said while it can still be started again.
 *
 * One small difference in the recorded conditions makes two runs incomparable, and a run cannot be edited. Finding that
 * out after an hour of capturing is too late.
 */
export function comparabilityPanel(db: DatabaseSync, projectId: string, detail: RunDetail): Html {
  const { run } = detail;
  if (run.status === 'CANCELLED') {
    return html``;
  }
  const earlier = listEarlierRuns(db, projectId, run);
  const latest = earlier[0];
  if (latest === undefined) {
    return html``;
  }
  const comparable = earlier.find(
    (entry) => comparabilityReasons({ prior: entry, current: run }).length === 0,
  );
  const shown = comparable ?? latest;
  const link = html`<a href="/projects/${projectId}/runs/${shown.id}">${shown.name}</a>
    (${formatDate(shown.captureFrom)})`;
  return html`
    <section class="card">
      <h2>Compared with earlier runs</h2>
      ${
        comparable === undefined
          ? html`
              <p>Not comparable with ${link}:</p>
              <ul>
                ${comparabilityReasons({ prior: latest, current: run }).map((reason) => html`<li>${reason}</li>`)}
              </ul>
              ${
                run.status === 'OPEN'
                  ? html`<p class="small">
                      If a difference is a mistake, cancel this run and
                      <a href="/projects/${projectId}/runs/new?from=${latest.id}"
                        >repeat ${latest.name}</a
                      >
                      instead.
                    </p>`
                  : ''
              }
            `
          : html`<p>
              Same recorded conditions as ${link}.
              <a href="/projects/${projectId}/trends">See them side by side</a>
            </p>`
      }
    </section>
  `;
}

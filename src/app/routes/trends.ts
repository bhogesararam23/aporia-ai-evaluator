import type { MetricResult } from '../../core/metricsCommon.ts';
import type { RunMetrics } from '../../core/metrics.ts';
import { comparabilityReasons, type ComparableConfiguration } from '../../core/runComparison.ts';
import {
  groupComparableRuns,
  repeatPattern,
  REPEAT_PATTERN_LABELS,
  type RunSeries,
  type SeriesRun,
} from '../../core/runSeries.ts';
import { GROUNDING_MODE_LABELS, type GroundingMode } from '../../core/vocabulary.ts';
import { getProjectOrThrow } from '../../persistence/repositories/projects.ts';
import {
  getRunOrThrow,
  listRuns,
  type ObservationRecord,
  type RunDetail,
} from '../../persistence/repositories/runs.ts';
import { htmlResponse } from '../http/responses.ts';
import type { RouteDefinition } from '../http/types.ts';
import { computeMetricsForRun } from '../runMetrics.ts';
import {
  assessmentBadge,
  emptyState,
  formatDate,
  formatPercent,
  pageHeader,
  plural,
} from '../views/components.ts';
import { html, type Html } from '../views/html.ts';
import { layout, projectNav } from '../views/layout.ts';

/** Columns beyond this are unreadable. The page says when earlier runs are left out. */
const MAX_COLUMNS = 8;

const METRICS = [
  'mentionRate',
  'claimFidelityRate',
  'attributionCorrectnessRate',
  'citationSupportRate',
  'targetSourceCitationRate',
  'anySourceCitationRate',
  'observedAnswerCoverage',
] as const satisfies readonly (keyof RunMetrics)[];

const QUESTION_DIMENSIONS = [
  { dimension: 'PRESENCE', title: 'Was the target mentioned?' },
  { dimension: 'FIDELITY', title: 'Was the answer accurate?' },
] as const;

interface TrendRun extends SeriesRun {
  readonly detail: RunDetail;
  readonly metrics: RunMetrics;
}

function toTrendRun(detail: RunDetail): TrendRun {
  const { run } = detail;
  return {
    id: run.id,
    captureFrom: run.captureFrom,
    querySetId: run.querySetId,
    providerLabel: run.providerLabel,
    modelLabel: run.modelLabel,
    interfaceLabel: run.interfaceLabel,
    groundingMode: run.groundingMode,
    locale: run.locale,
    region: run.region,
    conditions: run.conditions,
    detail,
    metrics: computeMetricsForRun(detail),
  };
}

function figure(metric: MetricResult): Html {
  return metric.value === null
    ? html`<span class="muted">No data</span>`
    : html`${formatPercent(metric.value)}
        <div class="small muted">${metric.numerator ?? 0} of ${metric.denominator}</div>`;
}

function configurationText(configuration: ComparableConfiguration): string {
  return [
    configuration.providerLabel,
    configuration.modelLabel ?? 'model not recorded',
    configuration.interfaceLabel,
    GROUNDING_MODE_LABELS[configuration.groundingMode as GroundingMode],
    configuration.region === null
      ? configuration.locale
      : `${configuration.locale} / ${configuration.region}`,
  ].join(' · ');
}

function runHeadings(projectId: string, runs: readonly TrendRun[]): Html[] {
  return runs.map(
    (run) => html`
      <th scope="col">
        <a href="/projects/${projectId}/runs/${run.id}">${run.detail.run.name}</a>
        <div class="small">${formatDate(run.captureFrom)}</div>
      </th>
    `,
  );
}

function metricTable(projectId: string, runs: readonly TrendRun[]): Html {
  return html`
    <div class="table-wrap" tabindex="0" role="region" aria-label="Figures by run">
      <table>
        <caption>
          Figures by run, earliest capture first
        </caption>
        <thead>
          <tr>
            <th scope="col">Figure</th>
            ${runHeadings(projectId, runs)}
          </tr>
        </thead>
        <tbody>
          ${METRICS.map(
            (key) => html`
              <tr>
                <th scope="row">${runs[0]?.metrics[key].label ?? key}</th>
                ${runs.map((run) => html`<td>${figure(run.metrics[key])}</td>`)}
              </tr>
            `,
          )}
        </tbody>
      </table>
    </div>
  `;
}

/** The latest label of each answer to one question, or `null` when no usable answer was assessed. */
function labelsFor(run: TrendRun, queryId: string, dimension: string): string[] | null {
  const labels = run.detail.observations
    .filter(
      (observation) =>
        observation.queryId === queryId &&
        observation.voidedAt === null &&
        observation.status === 'COMPLETED',
    )
    .flatMap((observation) => latestLabel(observation, dimension) ?? []);
  return labels.length === 0 ? null : labels;
}

function latestLabel(observation: ObservationRecord, dimension: string): string | null {
  const versions = observation.assessments
    .filter((assessment) => assessment.dimension === dimension)
    .sort((left, right) => right.version - left.version);
  return versions[0]?.label ?? null;
}

function questionTable(
  projectId: string,
  runs: readonly TrendRun[],
  view: (typeof QUESTION_DIMENSIONS)[number],
): Html {
  const queries = runs[0]?.detail.querySet.queries ?? [];
  return html`
    <h3>${view.title}</h3>
    <div class="table-wrap" tabindex="0" role="region" aria-label="${view.title}">
      <table>
        <caption>
          Reviewer’s label for each question in each run
        </caption>
        <thead>
          <tr>
            <th scope="col">Question</th>
            ${runHeadings(projectId, runs)}
            <th scope="col">Across runs</th>
          </tr>
        </thead>
        <tbody>
          ${queries.map((query) => {
            const labels = runs.map((run) => labelsFor(run, query.id, view.dimension));
            return html`
              <tr>
                <th scope="row">${query.text}</th>
                ${labels.map(
                  (entry) => html`
                    <td>
                      ${entry === null ? html`<span class="muted">Not assessed</span>` : entry.map(assessmentBadge)}
                    </td>
                  `,
                )}
                <td>${REPEAT_PATTERN_LABELS[repeatPattern(labels)]}</td>
              </tr>
            `;
          })}
        </tbody>
      </table>
    </div>
  `;
}

function seriesSection(projectId: string, series: RunSeries<TrendRun>): Html {
  const shown = series.runs.slice(-MAX_COLUMNS);
  const set = shown[0]?.detail.querySet.set;
  return html`
    <section class="card">
      <h2>${set?.name ?? 'Query set'} v${set?.version ?? ''}</h2>
      <p class="small muted">
        ${configurationText(series.configuration)}<br />
        Conditions: ${series.configuration.conditions ?? 'not recorded'}
      </p>
      ${
        shown.length < series.runs.length
          ? html`<p class="small">
              Showing the latest ${shown.length} of ${series.runs.length} runs.
            </p>`
          : ''
      }
      ${metricTable(projectId, shown)}
      ${QUESTION_DIMENSIONS.map((view) => questionTable(projectId, shown, view))}
    </section>
  `;
}

/** Why a run stands alone: the difference from the latest other run that asked the same questions. */
function aloneReason(run: TrendRun, all: readonly TrendRun[]): string[] {
  const other = all
    .filter((entry) => entry.id !== run.id && entry.querySetId === run.querySetId)
    .sort((left, right) => (left.captureFrom < right.captureFrom ? 1 : -1))[0];
  if (other === undefined) {
    return ['No other finalized run used this version of the query set.'];
  }
  const [prior, current] =
    other.captureFrom <= run.captureFrom ? ([other, run] as const) : ([run, other] as const);
  return comparabilityReasons({ prior, current });
}

export const trendRoutes: RouteDefinition[] = [
  {
    method: 'GET',
    path: '/projects/:projectId/trends',
    handler: (context) => {
      const { db } = context.deps;
      const projectId = context.params['projectId'] ?? '';
      getProjectOrThrow(db, projectId);
      const runs = listRuns(db, projectId)
        .filter((run) => run.status === 'FINALIZED')
        .map((run) => toTrendRun(getRunOrThrow(db, projectId, run.id)));
      const series = groupComparableRuns(runs);
      const comparable = series.filter((entry) => entry.runs.length > 1);
      const alone = series.flatMap((entry) => (entry.runs.length === 1 ? entry.runs : []));
      const body = html`
        ${pageHeader(
          'Change over time',
          'Finalized runs that asked the same questions under the same recorded conditions, side by side.',
        )}
        <div class="notice" role="note">
          Answers to one question vary by themselves, and these samples are small. A difference
          between runs does not show that something you changed caused it.
        </div>
        ${
          comparable.length === 0
            ? emptyState(
                'Nothing to compare yet',
                'Finalize two runs with the same query-set version, provider, model, interface, locale and conditions.',
              )
            : html`<div class="stack">
                ${comparable.map((entry) => seriesSection(projectId, entry))}
              </div>`
        }
        ${
          alone.length === 0
            ? ''
            : html`
                <h2>Not comparable</h2>
                <p>${plural(alone.length, 'run')} with no comparable partner.</p>
                <ul>
                  ${alone.map(
                    (run) => html`
                      <li>
                        <a href="/projects/${projectId}/runs/${run.id}">${run.detail.run.name}</a>
                        <ul class="small">
                          ${aloneReason(run, runs).map((reason) => html`<li>${reason}</li>`)}
                        </ul>
                      </li>
                    `,
                  )}
                </ul>
              `
        }
      `;
      return htmlResponse(
        layout({
          title: 'Change over time',
          body,
          notice: null,
          navigation: projectNav({ projectId, current: 'trends' }),
        }),
      );
    },
  },
];

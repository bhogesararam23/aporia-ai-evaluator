import {
  DEFAULT_REVIEW_INTERVAL,
  SOURCE_CHECK_OUTCOMES,
  SOURCE_CHECK_OUTCOME_LABELS,
  sourceStanding,
} from '../../core/sourceReview.ts';
import {
  enumValue,
  isoDateTime,
  issuesOf,
  optionalHttpUrl,
  requiredText,
  valid,
  type ValidationIssue,
} from '../../core/validation.ts';
import {
  EVIDENCE_RELATION_LABELS,
  SOURCE_ACCESS_ROUTE_LABELS,
  SOURCE_INDEPENDENCE_LABELS,
  SOURCE_TYPE_LABELS,
  type EvidenceRelation,
} from '../../core/vocabulary.ts';
import { AppError } from '../../errors.ts';
import { listSubjectDisputes } from '../../persistence/repositories/disputes.ts';
import { getSource, type SourceRecord } from '../../persistence/repositories/evidence.ts';
import { getProjectOrThrow } from '../../persistence/repositories/projects.ts';
import {
  listSourceChecks,
  listSourceUses,
  recordSourceCheck,
  type SourceCheckRecord,
} from '../../persistence/repositories/sourceChecks.ts';
import { dateTimeLocalValue, normalizeDateTimeInput } from '../forms.ts';
import { htmlResponse, redirectWithNotice } from '../http/responses.ts';
import { writeContext, type RequestContext, type RouteDefinition } from '../http/types.ts';
import {
  csrfField,
  dateTimeField,
  definitionRow,
  errorSummary,
  externalUrl,
  formatDate,
  formatDateTime,
  pageHeader,
  plural,
  selectField,
  submitButton,
  textareaField,
  textField,
  valueOf,
} from '../views/components.ts';
import { disputePanel, openDisputeNotice } from '../views/disputes.ts';
import { html, type Html } from '../views/html.ts';
import { layout, projectNav } from '../views/layout.ts';
import { duplicateList, projectDuplicates, sourceCheckBadge } from '../views/sourceReview.ts';

function requireSource(context: RequestContext): SourceRecord {
  const projectId = context.params['projectId'] ?? '';
  getProjectOrThrow(context.deps.db, projectId);
  const source = getSource(context.deps.db, projectId, context.params['sourceId'] ?? '');
  if (source === null) {
    throw new AppError('NOT_FOUND', 'Source not found.');
  }
  return source;
}

function checkForm(
  context: RequestContext,
  source: SourceRecord,
  issues: readonly ValidationIssue[],
): Html {
  const values = context.fields;
  return html`
    <form
      method="post"
      action="/projects/${source.projectId}/sources/${source.id}/checks"
      novalidate
    >
      ${csrfField(context.csrfToken)}
      ${selectField({
        name: 'outcome',
        label: 'What did you find?',
        value: valueOf(values, 'outcome'),
        issues,
        includeBlank: 'Choose…',
        options: SOURCE_CHECK_OUTCOMES.map((value) => ({
          value,
          label: SOURCE_CHECK_OUTCOME_LABELS[value],
        })),
      })}
      ${textareaField({
        name: 'note',
        label: 'Details',
        value: valueOf(values, 'note'),
        issues,
        rows: 3,
        maxLength: 4000,
        help: 'Needed unless the source still says the same.',
      })}
      ${textField({
        name: 'newUri',
        label: 'New address',
        value: valueOf(values, 'newUri'),
        issues,
        type: 'url',
        maxLength: 2048,
        help: 'Only if it moved.',
      })}
      ${dateTimeField({
        name: 'checkedAt',
        label: 'When you looked',
        value: valueOf(values, 'checkedAt', dateTimeLocalValue(context.now)),
        issues,
        required: true,
      })}
      ${textField({
        name: 'reviewer',
        label: 'Who looked',
        value: valueOf(values, 'reviewer', context.deps.config.operator),
        issues,
        required: true,
        maxLength: 200,
      })}
      <div class="form-actions">${submitButton('Record check')}</div>
    </form>
  `;
}

function history(checks: readonly SourceCheckRecord[]): Html {
  return checks.length === 0
    ? html`<p class="muted">Nobody has recorded looking at it again.</p>`
    : html`
        <ul class="audit-list">
          ${checks.map(
            (check) => html`
              <li>
                ${sourceCheckBadge(check.outcome)} ${formatDateTime(check.checkedAt)} ·
                ${check.reviewer}
                ${check.note === null ? '' : html`<p class="preserve-lines">${check.note}</p>`}
                ${check.newUri === null ? '' : html`<div>New address: ${externalUrl(check.newUri)}</div>`}
              </li>
            `,
          )}
        </ul>
      `;
}

function sourcePage(
  context: RequestContext,
  source: SourceRecord,
  issues: readonly ValidationIssue[] = [],
): Html {
  const { db } = context.deps;
  const { projectId } = source;
  const checks = listSourceChecks(db, projectId).filter((check) => check.sourceId === source.id);
  const uses = listSourceUses(db, projectId, source.id);
  const disputes = listSubjectDisputes(db, projectId, 'SOURCE', source.id);
  const latest = checks[0] ?? null;
  const duplicates = projectDuplicates(db, projectId);
  const twins = duplicates.found.get(source.id) ?? [];
  const standing = sourceStanding({
    retrievedAt: source.retrievedAt,
    latestCheck: latest,
    now: context.now,
    intervalDays: DEFAULT_REVIEW_INTERVAL,
  });
  const body = html`
    ${pageHeader(
      source.title,
      `Last looked at ${formatDate(standing.lastSeenAt)}, ${plural(standing.daysSinceSeen, 'day')} ago.`,
      html`<a class="button" href="/projects/${projectId}/sources">All sources</a>`,
    )}
    ${errorSummary(issues)} ${openDisputeNotice(projectId, disputes)}
    ${
      standing.needsAttention && uses.length > 0
        ? html`<div class="notice" role="note">
            <strong>The latest check found a change.</strong> The evidence below still says what was
            read on ${formatDate(source.retrievedAt)}. Review each use and decide whether it still
            holds.
          </div>`
        : ''
    }
    ${
      twins.length === 0
        ? ''
        : html`
            <section class="card">
              <h2>Possibly the same source</h2>
              ${duplicateList(projectId, duplicates.sources, twins)}
              <p class="small">
                If they are one source, their evidence should count once. Aporia changes nothing by
                itself; record the evidence under one of them and change the relationship of the
                other.
              </p>
            </section>
          `
    }
    <div class="grid">
      <section class="card">
        <h2>As recorded</h2>
        <dl class="definition-list">
          ${definitionRow('Address', externalUrl(source.canonicalUri))}
          ${definitionRow('Author', html`${source.author ?? 'Not recorded'}`)}
          ${definitionRow('Publisher', html`${source.publisher ?? 'Not recorded'}`)}
          ${definitionRow('Type', html`${SOURCE_TYPE_LABELS[source.sourceType]}`)}
          ${definitionRow('Independence', html`${SOURCE_INDEPENDENCE_LABELS[source.independence]}`)}
          ${definitionRow('Read through', html`${SOURCE_ACCESS_ROUTE_LABELS[source.accessRoute]}`)}
          ${definitionRow('Retrieved', html`${formatDateTime(source.retrievedAt)}`)}
          ${definitionRow('Published', html`${source.publicationDate ?? 'Not recorded'}`)}
          ${definitionRow('Language', html`${source.language}`)}
        </dl>
        ${source.notes === null ? '' : html`<p class="preserve-lines">${source.notes}</p>`}
      </section>
      <section class="card">
        <h2>Record another look</h2>
        <p class="small muted">
          Open the source yourself. Aporia does not fetch it, and a check changes no evidence.
        </p>
        ${checkForm(context, source, issues)}
      </section>
    </div>
    <section class="card">
      <h2>Checks since then</h2>
      ${history(checks)}
    </section>
    <section class="card">
      <h2>Used as evidence</h2>
      ${
        uses.length === 0
          ? html`<p class="muted">No current claim rests on it.</p>`
          : html`<ul>
              ${uses.map(
                (use) => html`
                  <li>
                    <a href="/projects/${projectId}/claims/${use.claimId}">${use.claimText}</a>
                    <div class="small">
                      ${EVIDENCE_RELATION_LABELS[use.relation as EvidenceRelation]}:
                      “${use.propositionText}”
                    </div>
                    <blockquote class="small">${use.excerpt} (${use.locator})</blockquote>
                  </li>
                `,
              )}
            </ul>`
      }
    </section>
    ${disputePanel({ projectId, subjectType: 'SOURCE', subjectId: source.id, disputes })}
  `;
  return layout({
    title: source.title,
    body,
    notice: context.url.searchParams.get('notice'),
    navigation: projectNav({ projectId, current: 'sources' }),
  });
}

export const sourceReviewRoutes: RouteDefinition[] = [
  {
    method: 'GET',
    path: '/projects/:projectId/sources/:sourceId',
    handler: (context) => htmlResponse(sourcePage(context, requireSource(context))),
  },
  {
    method: 'POST',
    path: '/projects/:projectId/sources/:sourceId/checks',
    handler: (context) => {
      const source = requireSource(context);
      const { fields } = context;
      const outcome = enumValue(fields.get('outcome'), 'outcome', SOURCE_CHECK_OUTCOMES);
      const note =
        (outcome.ok && outcome.value !== 'UNCHANGED') || (fields.get('note') ?? '').trim() !== ''
          ? requiredText(fields.get('note'), 'note', { min: 3, max: 4000, multiline: true })
          : valid(null);
      const newUri = optionalHttpUrl(fields.get('newUri'), 'newUri');
      const checkedAt = isoDateTime(normalizeDateTimeInput(fields.get('checkedAt')), 'checkedAt');
      const reviewer = requiredText(fields.get('reviewer'), 'reviewer', { max: 200 });
      const issues = issuesOf(outcome, note, newUri, checkedAt, reviewer);
      if (outcome.ok && newUri.ok) {
        const moved = outcome.value === 'MOVED';
        const given = (newUri.value ?? null) !== null;
        if (moved && !given) {
          issues.push({ field: 'newUri', message: 'Give the address it moved to.' });
        } else if (!moved && given) {
          issues.push({
            field: 'newUri',
            message: 'Leave this empty unless the source moved to another address.',
          });
        }
      }
      if (checkedAt.ok && Date.parse(checkedAt.value) > Date.parse(context.now) + 60_000) {
        issues.push({ field: 'checkedAt', message: 'This time is in the future.' });
      }
      if (
        issues.length > 0 ||
        !outcome.ok ||
        !note.ok ||
        !newUri.ok ||
        !checkedAt.ok ||
        !reviewer.ok
      ) {
        return htmlResponse(sourcePage(context, source, issues), 422);
      }
      recordSourceCheck(
        context.deps.db,
        source.projectId,
        source.id,
        {
          outcome: outcome.value,
          note: note.value,
          newUri: newUri.value ?? null,
          checkedAt: checkedAt.value,
          reviewer: reviewer.value,
        },
        writeContext(context),
      );
      return redirectWithNotice(
        `/projects/${source.projectId}/sources/${source.id}`,
        'source-checked',
      );
    },
  },
];

import {
  DISPUTE_ORIGIN_LABELS,
  DISPUTE_ORIGINS,
  DISPUTE_STATUS_DESCRIPTIONS,
  DISPUTE_STATUS_LABELS,
  DISPUTE_STATUSES,
  DISPUTE_SUBJECT_LABELS,
  DISPUTE_SUBJECT_TYPES,
  DISPUTE_TRANSITIONS,
  isDisputeDecision,
  isUnresolvedDispute,
  type DisputeStatus,
  type DisputeSubjectType,
} from '../../core/disputes.ts';
import {
  dateOnly,
  enumValue,
  issuesOf,
  optionalText,
  requiredText,
  type ValidationIssue,
} from '../../core/validation.ts';
import { AppError } from '../../errors.ts';
import {
  createDispute,
  getDispute,
  getDisputeSubject,
  listDisputes,
  recordDisputeEvent,
  type DisputeRecord,
  type DisputeSubject,
} from '../../persistence/repositories/disputes.ts';
import { getProjectOrThrow } from '../../persistence/repositories/projects.ts';
import { htmlResponse, redirectWithNotice } from '../http/responses.ts';
import { writeContext, type RequestContext, type RouteDefinition } from '../http/types.ts';
import {
  csrfField,
  dateField,
  definitionRow,
  emptyState,
  errorSummary,
  formatDateTime,
  pageHeader,
  plural,
  selectField,
  submitButton,
  textareaField,
  valueOf,
} from '../views/components.ts';
import { disputeStatusBadge } from '../views/disputes.ts';
import { html, type Html } from '../views/html.ts';
import { layout, projectNav } from '../views/layout.ts';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const SUBJECT_PATHS: Record<DisputeSubjectType, string> = {
  CLAIM: 'claims',
  ACHIEVEMENT: 'achievements',
  SOURCE: 'sources',
  RUN: 'runs',
  FINDING: 'findings',
  REPORT: 'reports',
};

function subjectPath(projectId: string, type: DisputeSubjectType, id: string): string {
  const section = `/projects/${projectId}/${SUBJECT_PATHS[type]}`;
  // Sources have no page of their own.
  return type === 'SOURCE' ? section : `${section}/${id}`;
}

function page(title: string, body: Html, projectId: string, notice: string | null = null): Html {
  return layout({
    title,
    body,
    notice,
    navigation: projectNav({ projectId, current: 'disputes' }),
  });
}

function requireSubject(context: RequestContext, type: unknown, id: unknown): DisputeSubject {
  const projectId = context.params['projectId'] ?? '';
  const parsed = enumValue(type, 'subjectType', DISPUTE_SUBJECT_TYPES);
  const subject =
    parsed.ok && typeof id === 'string'
      ? getDisputeSubject(context.deps.db, projectId, parsed.value, id)
      : null;
  if (subject === null) {
    throw new AppError('NOT_FOUND', 'The record being challenged was not found.');
  }
  return subject;
}

function createForm(
  context: RequestContext,
  subject: DisputeSubject,
  issues: readonly ValidationIssue[],
): Html {
  const projectId = context.params['projectId'] ?? '';
  const values = context.fields;
  return html`
    ${pageHeader(
      'Record a dispute',
      'Write down a challenge to a record so it can be reviewed. The record itself does not change.',
    )}
    ${errorSummary(issues)}
    <dl class="definition-list">
      ${definitionRow('Record', html`${DISPUTE_SUBJECT_LABELS[subject.type]}: ${subject.label}`)}
    </dl>
    <form class="form-narrow" method="post" action="/projects/${projectId}/disputes" novalidate>
      ${csrfField(context.csrfToken)}
      <input type="hidden" name="subjectType" value="${subject.type}" />
      <input type="hidden" name="subjectId" value="${subject.id}" />
      ${textareaField({
        name: 'challengedStatement',
        label: 'Exact statement being challenged',
        value: valueOf(values, 'challengedStatement'),
        issues,
        rows: 2,
        required: true,
        maxLength: 4000,
        help: 'Quote the words in question, not the whole record.',
      })}
      ${textareaField({
        name: 'grounds',
        label: 'Why it is challenged',
        value: valueOf(values, 'grounds'),
        issues,
        rows: 4,
        required: true,
        maxLength: 8000,
      })}
      ${textareaField({
        name: 'supportingMaterial',
        label: 'Supporting material',
        value: valueOf(values, 'supportingMaterial'),
        issues,
        rows: 3,
        maxLength: 8000,
        help: 'Addresses, documents or locations a reviewer can check.',
      })}
      ${selectField({
        name: 'origin',
        label: 'Who raised it',
        value: valueOf(values, 'origin', 'OPERATOR'),
        issues,
        required: true,
        options: DISPUTE_ORIGINS.map((origin) => ({
          value: origin,
          label: DISPUTE_ORIGIN_LABELS[origin],
        })),
        help: 'A category only. Do not enter names, email addresses or private details in this record.',
      })}
      ${dateField({
        name: 'receivedAt',
        label: 'Date received',
        value: valueOf(values, 'receivedAt', context.now.slice(0, 10)),
        issues,
      })}
      <div class="form-actions">
        ${submitButton('Record dispute')}
        <a
          class="button button-secondary"
          href="${subjectPath(projectId, subject.type, subject.id)}"
          >Cancel</a
        >
      </div>
    </form>
  `;
}

const ACTION_LABELS: Record<DisputeStatus, string> = {
  OPEN: '',
  UNDER_REVIEW: 'Start review',
  UPHELD: 'Uphold',
  PARTLY_UPHELD: 'Partly uphold',
  NOT_UPHELD: 'Do not uphold',
  WITHDRAWN: 'Record as withdrawn',
};

function eventForm(
  context: RequestContext,
  dispute: DisputeRecord,
  issues: readonly ValidationIssue[],
): Html {
  const appeal = !isUnresolvedDispute(dispute.status);
  const options = DISPUTE_TRANSITIONS[dispute.status];
  const decides = options.some(isDisputeDecision);
  return html`
    <section class="card">
      <h2>${appeal ? 'Appeal this outcome' : 'Record the next step'}</h2>
      <form
        class="form-narrow"
        method="post"
        action="/projects/${dispute.projectId}/disputes/${dispute.id}/events"
        novalidate
      >
        ${csrfField(context.csrfToken)}
        ${selectField({
          name: 'status',
          label: 'Step',
          value: valueOf(context.fields, 'status', options[0] ?? ''),
          issues,
          required: true,
          options: options.map((status) => ({
            value: status,
            label: appeal ? 'Reopen for review' : ACTION_LABELS[status],
          })),
        })}
        ${textareaField({
          name: 'rationale',
          label: 'Reason',
          value: valueOf(context.fields, 'rationale'),
          issues,
          rows: 4,
          required: true,
          maxLength: 8000,
        })}
        ${
          decides
            ? html`
                ${textareaField({
                  name: 'evidenceConsidered',
                  label: 'Evidence considered',
                  value: valueOf(context.fields, 'evidenceConsidered'),
                  issues,
                  rows: 3,
                  maxLength: 8000,
                  help: 'Required for a decision. Say what you examined, including anything that points the other way.',
                })}
                ${textareaField({
                  name: 'conflictStatement',
                  label: 'Conflicts of interest',
                  value: valueOf(context.fields, 'conflictStatement'),
                  issues,
                  rows: 2,
                  maxLength: 2000,
                  help: 'Required for a decision. Write “None” only if that is true; reviewing your own work is a conflict.',
                })}
              `
            : ''
        }
        <div class="form-actions">${submitButton('Record step')}</div>
      </form>
    </section>
  `;
}

function detailBody(
  context: RequestContext,
  dispute: DisputeRecord,
  issues: readonly ValidationIssue[],
): Html {
  const { projectId } = dispute;
  const now = getDisputeSubject(context.deps.db, projectId, dispute.subjectType, dispute.subjectId);
  const changed =
    now === null ||
    now.label !== dispute.subjectLabel ||
    now.revisionId !== dispute.subjectRevisionId;
  return html`
    ${pageHeader(
      `Dispute ${dispute.referenceNumber}`,
      DISPUTE_STATUS_DESCRIPTIONS[dispute.status],
      html`<a class="button" href="/projects/${projectId}/disputes">All disputes</a>`,
    )}
    ${errorSummary(issues)}
    <dl class="definition-list">
      ${definitionRow('Status', disputeStatusBadge(dispute.status))}
      ${definitionRow(
        DISPUTE_SUBJECT_LABELS[dispute.subjectType],
        html`<a href="${subjectPath(projectId, dispute.subjectType, dispute.subjectId)}"
            >${dispute.subjectLabel}</a
          >
          ${
            changed
              ? html`<div class="small">
                  The record has changed since this was raised. It now reads:
                  ${now?.label ?? 'not available'}
                </div>`
              : ''
          }`,
      )}
      ${definitionRow('Statement challenged', html`<blockquote>${dispute.challengedStatement}</blockquote>`)}
      ${definitionRow('Grounds', html`<div class="preserve-lines">${dispute.grounds}</div>`)}
      ${definitionRow(
        'Supporting material',
        dispute.supportingMaterial === null
          ? html`<span class="muted">None supplied</span>`
          : html`<div class="preserve-lines">${dispute.supportingMaterial}</div>`,
      )}
      ${definitionRow('Raised by', html`${DISPUTE_ORIGIN_LABELS[dispute.origin]}, received ${dispute.receivedAt}`)}
    </dl>
    <h2>History</h2>
    <ol class="audit-list">
      ${dispute.events.map(
        (event) => html`
          <li>
            <strong>${DISPUTE_STATUS_LABELS[event.status]}</strong>
            <span class="small muted">${formatDateTime(event.createdAt)} · ${event.reviewer}</span>
            ${event.rationale === null ? '' : html`<div class="preserve-lines">${event.rationale}</div>`}
            ${event.evidenceConsidered === null ? '' : html`<div class="small">Evidence considered: ${event.evidenceConsidered}</div>`}
            ${event.conflictStatement === null ? '' : html`<div class="small">Conflicts of interest: ${event.conflictStatement}</div>`}
          </li>
        `,
      )}
    </ol>
    ${
      dispute.status === 'UPHELD' || dispute.status === 'PARTLY_UPHELD'
        ? html`<div class="notice" role="note">
            This decision did not change the record. Correct it with a new revision, assessment or
            report. Files you already exported or published are not updated.
          </div>`
        : ''
    }
    ${eventForm(context, dispute, issues)}
  `;
}

function requireDispute(context: RequestContext): DisputeRecord {
  const dispute = getDispute(
    context.deps.db,
    context.params['projectId'] ?? '',
    context.params['disputeId'] ?? '',
  );
  if (dispute === null) {
    throw new AppError('NOT_FOUND', 'Dispute not found.');
  }
  return dispute;
}

export const disputeRoutes: RouteDefinition[] = [
  {
    method: 'GET',
    path: '/projects/:projectId/disputes',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const project = getProjectOrThrow(context.deps.db, projectId);
      const disputes = listDisputes(context.deps.db, projectId);
      const open = disputes.filter((entry) => isUnresolvedDispute(entry.status)).length;
      const body = html`
        ${pageHeader(
          'Corrections and disputes',
          'Challenges to records in this project, and how each was decided.',
        )}
        ${
          disputes.length === 0
            ? emptyState(
                'No disputes recorded',
                'Open a claim, achievement, source, run, finding or report and choose “Record a dispute or correction request”.',
              )
            : html`
                <p>${plural(open, 'dispute')} unresolved of ${disputes.length}.</p>
                <div
                  class="table-wrap"
                  tabindex="0"
                  role="region"
                  aria-label="Disputes in ${project.project.name}"
                >
                  <table>
                    <caption>
                      Disputes in ${project.project.name}, newest first
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Number</th>
                        <th scope="col">Record</th>
                        <th scope="col">Statement challenged</th>
                        <th scope="col">Status</th>
                        <th scope="col">Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${disputes.map(
                        (entry) => html`
                          <tr>
                            <td>
                              <a href="/projects/${projectId}/disputes/${entry.id}"
                                >Dispute ${entry.referenceNumber}</a
                              >
                            </td>
                            <td>
                              ${entry.subjectLabel}
                              <div class="small muted">
                                ${DISPUTE_SUBJECT_LABELS[entry.subjectType]}
                              </div>
                            </td>
                            <td>${entry.challengedStatement}</td>
                            <td>${disputeStatusBadge(entry.status)}</td>
                            <td>${entry.receivedAt}</td>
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
        page('Corrections and disputes', body, projectId, context.url.searchParams.get('notice')),
      );
    },
  },
  {
    method: 'GET',
    path: '/projects/:projectId/disputes/new',
    handler: (context) => {
      const query = context.url.searchParams;
      const subject = requireSubject(context, query.get('subjectType'), query.get('subjectId'));
      return htmlResponse(
        page(
          'Record a dispute',
          createForm(context, subject, []),
          context.params['projectId'] ?? '',
        ),
      );
    },
  },
  {
    method: 'POST',
    path: '/projects/:projectId/disputes',
    handler: (context) => {
      const projectId = context.params['projectId'] ?? '';
      const { fields } = context;
      const subject = requireSubject(context, fields.get('subjectType'), fields.get('subjectId'));
      const statement = requiredText(fields.get('challengedStatement'), 'challengedStatement', {
        min: 3,
        max: 4000,
        multiline: true,
      });
      const grounds = requiredText(fields.get('grounds'), 'grounds', {
        min: 3,
        max: 8000,
        multiline: true,
      });
      const material = optionalText(fields.get('supportingMaterial'), 'supportingMaterial', {
        max: 8000,
        multiline: true,
      });
      const origin = enumValue(fields.get('origin'), 'origin', DISPUTE_ORIGINS);
      const receivedAt = dateOnly(fields.get('receivedAt'), 'receivedAt');
      const issues = issuesOf(statement, grounds, material, origin, receivedAt);
      // A day of slack, because the date is local and the clock is UTC.
      if (receivedAt.ok && Date.parse(receivedAt.value) > Date.parse(context.now) + ONE_DAY_MS) {
        issues.push({ field: 'receivedAt', message: 'This date is in the future.' });
      }
      if (
        issues.length > 0 ||
        !statement.ok ||
        !grounds.ok ||
        !material.ok ||
        !origin.ok ||
        !receivedAt.ok
      ) {
        return htmlResponse(
          page('Record a dispute', createForm(context, subject, issues), projectId),
          422,
        );
      }
      const dispute = createDispute(
        context.deps.db,
        projectId,
        {
          subjectType: subject.type,
          subjectId: subject.id,
          challengedStatement: statement.value,
          grounds: grounds.value,
          supportingMaterial: material.value ?? null,
          origin: origin.value,
          receivedAt: receivedAt.value,
        },
        writeContext(context),
      );
      return redirectWithNotice(
        `/projects/${projectId}/disputes/${dispute.id}`,
        'dispute-recorded',
      );
    },
  },
  {
    method: 'GET',
    path: '/projects/:projectId/disputes/:disputeId',
    handler: (context) => {
      const dispute = requireDispute(context);
      return htmlResponse(
        page(
          `Dispute ${String(dispute.referenceNumber)}`,
          detailBody(context, dispute, []),
          dispute.projectId,
          context.url.searchParams.get('notice'),
        ),
      );
    },
  },
  {
    method: 'POST',
    path: '/projects/:projectId/disputes/:disputeId/events',
    handler: (context) => {
      const dispute = requireDispute(context);
      const { fields } = context;
      const status = enumValue(fields.get('status'), 'status', DISPUTE_STATUSES);
      const rationale = requiredText(fields.get('rationale'), 'rationale', {
        min: 3,
        max: 8000,
        multiline: true,
      });
      const evidence = optionalText(fields.get('evidenceConsidered'), 'evidenceConsidered', {
        max: 8000,
        multiline: true,
      });
      const conflict = optionalText(fields.get('conflictStatement'), 'conflictStatement', {
        max: 2000,
        multiline: true,
      });
      const issues = issuesOf(status, rationale, evidence, conflict);
      if (status.ok && isDisputeDecision(status.value)) {
        if (evidence.ok && evidence.value === undefined) {
          issues.push({ field: 'evidenceConsidered', message: 'Say what evidence you examined.' });
        }
        if (conflict.ok && (conflict.value ?? '').length < 3) {
          issues.push({
            field: 'conflictStatement',
            message: 'State any conflict of interest, or “None”.',
          });
        }
      }
      if (issues.length > 0 || !status.ok || !rationale.ok || !evidence.ok || !conflict.ok) {
        return htmlResponse(
          page(
            `Dispute ${String(dispute.referenceNumber)}`,
            detailBody(context, dispute, issues),
            dispute.projectId,
          ),
          422,
        );
      }
      const decision = isDisputeDecision(status.value);
      recordDisputeEvent(
        context.deps.db,
        dispute.projectId,
        dispute.id,
        {
          status: status.value,
          rationale: rationale.value,
          evidenceConsidered: decision ? (evidence.value ?? null) : null,
          conflictStatement: decision ? (conflict.value ?? null) : null,
          reviewer: context.deps.config.operator,
        },
        writeContext(context),
      );
      return redirectWithNotice(
        `/projects/${dispute.projectId}/disputes/${dispute.id}`,
        'dispute-updated',
      );
    },
  },
];

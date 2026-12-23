import {
  DISPUTE_STATUS_LABELS,
  isUnresolvedDispute,
  type DisputeStatus,
  type DisputeSubjectType,
} from '../../core/disputes.ts';
import type { DisputeRecord } from '../../persistence/repositories/disputes.ts';
import { plural, statusBadge } from './components.ts';
import { html, type Html } from './html.ts';

export function disputeStatusBadge(status: DisputeStatus): Html {
  return statusBadge(
    DISPUTE_STATUS_LABELS[status],
    isUnresolvedDispute(status) ? 'warn' : 'neutral',
  );
}

export function newDisputePath(
  projectId: string,
  type: DisputeSubjectType,
  subjectId: string,
): string {
  return `/projects/${projectId}/disputes/new?subjectType=${type}&subjectId=${encodeURIComponent(subjectId)}`;
}

function disputeList(projectId: string, disputes: readonly DisputeRecord[]): Html {
  return html`<ul>
    ${disputes.map(
      (entry) => html`
        <li>
          <a href="/projects/${projectId}/disputes/${entry.id}">Dispute ${entry.referenceNumber}</a>
          ${disputeStatusBadge(entry.status)}
          <div class="small">Challenged: ${entry.challengedStatement}</div>
        </li>
      `,
    )}
  </ul>`;
}

/** Warning for the top of a record. Empty when nothing is unresolved, so it never becomes background noise. */
export function openDisputeNotice(projectId: string, disputes: readonly DisputeRecord[]): Html {
  const open = disputes.filter((entry) => isUnresolvedDispute(entry.status));
  return open.length === 0
    ? html``
    : html`<div class="notice" role="note">
        <strong>${plural(open.length, 'unresolved dispute')}.</strong> Someone has challenged this
        record and nobody has decided yet. A challenge is not evidence that the record is wrong.
        ${disputeList(projectId, open)}
      </div>`;
}

/** The full history of challenges to one record, and the way to add one. */
export function disputePanel(options: {
  readonly projectId: string;
  readonly subjectType: DisputeSubjectType;
  readonly subjectId: string;
  readonly disputes: readonly DisputeRecord[];
}): Html {
  const { projectId, disputes } = options;
  return html`
    <section class="card">
      <h2>Corrections and disputes</h2>
      ${disputes.length === 0 ? html`<p class="muted">None recorded.</p>` : disputeList(projectId, disputes)}
      <p>
        <a href="${newDisputePath(projectId, options.subjectType, options.subjectId)}"
          >Record a dispute or correction request</a
        >
      </p>
    </section>
  `;
}

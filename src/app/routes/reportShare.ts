import type { ValidationIssue } from '../../core/validation.ts';
import { AppError } from '../../errors.ts';
import { getReport, type ReportRecord } from '../../persistence/repositories/reports.ts';
import { reportJson } from '../../reporting/csv.ts';
import {
  redactReport,
  REDACTION_CATEGORIES,
  REDACTION_CATEGORY_LABELS,
  type RedactionChoices,
} from '../../reporting/redaction.ts';
import type { ReportSnapshot } from '../../reporting/types.ts';
import { downloadResponse, htmlResponse } from '../http/responses.ts';
import type { RequestContext, RouteDefinition } from '../http/types.ts';
import {
  checkboxField,
  csrfField,
  errorSummary,
  pageHeader,
  textareaField,
  valueOf,
} from '../views/components.ts';
import { html, type Html } from '../views/html.ts';
import { renderReport } from '../views/report.ts';
import { sharedReportDocument } from '../views/sharedReport.ts';
import { layout, projectNav } from '../views/layout.ts';
import { recordReportExport, snapshotOf } from './reports.ts';
import { APP_CSS } from './static.ts';

const MAX_TERMS = 50;
const MAX_TERM_LENGTH = 200;

function requireReport(context: RequestContext): ReportRecord {
  const report = getReport(
    context.deps.db,
    context.params['projectId'] ?? '',
    context.params['reportId'] ?? '',
  );
  if (report === null) {
    throw new AppError('NOT_FOUND', 'Report not found.');
  }
  return report;
}

function sharePage(
  context: RequestContext,
  report: ReportRecord,
  options: {
    readonly issues?: readonly ValidationIssue[];
    readonly preview?: ReportSnapshot;
    readonly initial?: boolean;
  },
): Html {
  const { projectId } = report;
  const issues = options.issues ?? [];
  const path = `/projects/${projectId}/reports/${report.id}`;
  const { preview } = options;
  return layout({
    title: 'Share a report',
    notice: null,
    navigation: projectNav({ projectId, current: 'reports' }),
    body: html`
      ${pageHeader(
        `Share report #${String(report.reportNumber)}`,
        'Make a copy with private text withheld. The stored report does not change, and Aporia sends nothing anywhere.',
        html`<a class="button" href="${path}">Back to the report</a>`,
      )}
      ${errorSummary(issues)}
      <form class="form-narrow" method="post" action="${path}/share" novalidate>
        ${csrfField(context.csrfToken)}
        <fieldset>
          <legend>Withhold</legend>
          ${REDACTION_CATEGORIES.map((category) =>
            checkboxField({
              name: `withhold_${category}`,
              label: REDACTION_CATEGORY_LABELS[category],
              checked:
                options.initial === true || context.fields.get(`withhold_${category}`) === 'on',
              issues,
            }),
          )}
        </fieldset>
        ${textareaField({
          name: 'terms',
          label: 'Also blank out these words',
          value: valueOf(context.fields, 'terms'),
          issues,
          rows: 4,
          help: 'One word or phrase per line, such as a person’s name. They are removed from the text that is kept, and are not stored.',
        })}
        <p class="small">
          Claims, questions and project names are kept unless you blank them out. Withholding is not
          anonymisation: someone who knows the subject may still recognise it. Read the preview
          before you share the file.
        </p>
        <div class="form-actions">
          <button class="button button-primary" type="submit" name="format" value="preview">
            Preview
          </button>
          ${
            preview === undefined
              ? ''
              : html`
                  <button class="button button-secondary" type="submit" name="format" value="html">
                    Download web page
                  </button>
                  <button class="button button-secondary" type="submit" name="format" value="json">
                    Download JSON
                  </button>
                `
          }
        </div>
      </form>
      ${
        preview === undefined
          ? ''
          : html`<h2 id="preview">Preview</h2>
              ${renderReport(preview, { embedded: true })}`
      }
    `,
  });
}

function choicesFrom(
  context: RequestContext,
):
  | { readonly ok: true; readonly choices: RedactionChoices }
  | { readonly ok: false; readonly issues: ValidationIssue[] } {
  const terms = (context.fields.get('terms') ?? '')
    .split(/\r\n|\r|\n/)
    .map((term) => term.trim())
    .filter((term) => term !== '');
  const issues: ValidationIssue[] = [];
  if (terms.length > MAX_TERMS) {
    issues.push({ field: 'terms', message: `Use ${String(MAX_TERMS)} lines or fewer.` });
  }
  if (terms.some((term) => term.length > MAX_TERM_LENGTH)) {
    issues.push({
      field: 'terms',
      message: `Keep each line to ${String(MAX_TERM_LENGTH)} characters or fewer.`,
    });
  }
  if (terms.some((term) => term.length < 2)) {
    // One letter would blank out most of the report.
    issues.push({ field: 'terms', message: 'Use at least two characters on each line.' });
  }
  return issues.length > 0
    ? { ok: false, issues }
    : {
        ok: true,
        choices: {
          categories: REDACTION_CATEGORIES.filter(
            (category) => context.fields.get(`withhold_${category}`) === 'on',
          ),
          terms,
        },
      };
}

export const reportShareRoutes: RouteDefinition[] = [
  {
    method: 'GET',
    path: '/projects/:projectId/reports/:reportId/share',
    handler: (context) =>
      htmlResponse(sharePage(context, requireReport(context), { initial: true })),
  },
  {
    method: 'POST',
    path: '/projects/:projectId/reports/:reportId/share',
    handler: (context) => {
      const report = requireReport(context);
      const parsed = choicesFrom(context);
      if (!parsed.ok) {
        return htmlResponse(sharePage(context, report, { issues: parsed.issues }), 422);
      }
      const shared = redactReport(snapshotOf(report), parsed.choices);
      const format = context.fields.get('format');
      if (format !== 'html' && format !== 'json') {
        return htmlResponse(sharePage(context, report, { preview: shared }));
      }
      // The words themselves are not recorded: the audit log would then hold exactly what was withheld.
      recordReportExport(context, report, `shared_${format}`, {
        withheld: [...parsed.choices.categories],
        termCount: parsed.choices.terms.length,
      });
      const name = `aporia-report-${String(report.reportNumber)}-shared`;
      return format === 'html'
        ? downloadResponse(
            sharedReportDocument(shared, APP_CSS).value,
            'text/html; charset=utf-8',
            `${name}.html`,
          )
        : downloadResponse(reportJson(shared), 'application/json; charset=utf-8', `${name}.json`);
    },
  },
];

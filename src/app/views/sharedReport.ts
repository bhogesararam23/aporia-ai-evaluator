import type { ReportSnapshot } from '../../reporting/types.ts';
import { html, raw, type Html } from './html.ts';
import { renderReport } from './report.ts';

/**
 * A report as one file that opens without Aporia, with its style inside and nothing to load.
 *
 * The page forbids every other resource itself, because the file leaves the server whose headers would do it.
 */
export function sharedReportDocument(snapshot: ReportSnapshot, css: string): Html {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta
          http-equiv="Content-Security-Policy"
          content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
        <title>${snapshot.report.title}</title>
        <style>
          ${raw(css)}
        </style>
      </head>
      <body>
        <main id="main" class="container">${renderReport(snapshot)}</main>
      </body>
    </html>`;
}

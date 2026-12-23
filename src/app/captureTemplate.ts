import type { RunDetail } from '../persistence/repositories/runs.ts';

/** The importer takes at most this many rows at once. The next template holds the questions still open. */
export const CAPTURE_TEMPLATE_ROWS = 200;

export interface CaptureTemplateRow {
  readonly query_ordinal: number;
  /** For the person filling it in. The importer uses the number, not this text. */
  readonly question: string;
  readonly status: string;
  readonly captured_at: string;
  readonly answer_text: string | null;
  readonly error_note: string | null;
  readonly citation_capture: string;
  readonly context_notes: string | null;
  readonly citations: readonly never[];
  readonly assessments: readonly never[];
}

/**
 * A file to fill in while capturing, one row for each question without an answer.
 *
 * What was observed is left blank, and the importer refuses blanks, so an untouched row can never become an observation.
 */
export function captureTemplate(detail: RunDetail): CaptureTemplateRow[] {
  const answered = new Set(
    detail.observations
      .filter((observation) => observation.voidedAt === null)
      .map((observation) => observation.queryId),
  );
  return detail.querySet.queries
    .filter((query) => !answered.has(query.id))
    .slice(0, CAPTURE_TEMPLATE_ROWS)
    .map((query) => ({
      query_ordinal: query.ordinal,
      question: query.text,
      status: '',
      captured_at: '',
      answer_text: null,
      error_note: null,
      citation_capture: '',
      context_notes: null,
      citations: [],
      assessments: [],
    }));
}

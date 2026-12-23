/**
 * Compact builders for a project with an approved query set and captured answers.
 *
 * Everything is synthetic: "Example assistant" is not a provider and no answer here was captured from one.
 */
import type { DatabaseSync } from 'node:sqlite';
import type { ObservationStatus } from '../../src/core/vocabulary.ts';
import { createSource } from '../../src/persistence/repositories/evidence.ts';
import {
  addQuery,
  approveQuerySet,
  createQuerySet,
} from '../../src/persistence/repositories/querySets.ts';
import {
  addCitation,
  addObservation,
  createRun,
  finalizeRun,
  recordObservationAssessment,
} from '../../src/persistence/repositories/runs.ts';

const context = { actor: 'Ram', at: '2026-12-01T12:00:00.000Z' };

export function seedSource(
  db: DatabaseSync,
  projectId: string,
  title: string,
  canonicalUri?: string,
  overrides: { readonly retrievedAt?: string; readonly publicationDate?: string } = {},
): string {
  return createSource(
    db,
    projectId,
    {
      title,
      canonicalUri,
      publisher: undefined,
      author: undefined,
      sourceType: 'PRIMARY_ARTIFACT',
      accessRoute: 'MANUAL_ENTRY',
      retrievedAt: overrides.retrievedAt ?? context.at,
      publicationDate: overrides.publicationDate,
      language: 'en',
      independence: 'UNKNOWN',
      notes: undefined,
    },
    context,
  ).id;
}

export interface SeededQuerySet {
  readonly setId: string;
  readonly queryIds: readonly string[];
}

export function seedQuerySet(
  db: DatabaseSync,
  projectId: string,
  queries: readonly string[] = ['What is the artifact?'],
  name = 'Core',
): SeededQuerySet {
  const set = createQuerySet(
    db,
    projectId,
    { name, description: undefined, locale: 'en' },
    context,
  );
  const queryIds = queries.map(
    (text) =>
      addQuery(
        db,
        projectId,
        set.set.id,
        {
          text,
          intent: 'DESCRIPTION',
          locale: undefined,
          region: undefined,
          branded: true,
          expectedElements: 'The artifact.',
          inclusionRationale: 'Baseline.',
        },
        context,
      ).id,
  );
  approveQuerySet(db, projectId, set.set.id, { reviewer: 'Ram', note: undefined }, context);
  return { setId: set.set.id, queryIds };
}

export interface SeedAnswer {
  readonly status?: ObservationStatus;
  readonly text?: string;
  readonly citations?: readonly string[];
  readonly presence?: string;
}

export interface SeededRun {
  readonly runId: string;
  readonly observationIds: readonly string[];
  readonly citationIds: readonly string[];
}

/** One run with one answer per query, in query order. */
export function seedRun(
  db: DatabaseSync,
  projectId: string,
  set: SeededQuerySet,
  answers: readonly SeedAnswer[],
  options: {
    readonly name?: string;
    readonly provider?: string;
    readonly capturedAt?: string;
    readonly finalize?: boolean;
  } = {},
): SeededRun {
  const capturedAt = options.capturedAt ?? '2026-12-01T10:00:00.000Z';
  const run = createRun(
    db,
    projectId,
    set.setId,
    {
      name: options.name ?? 'Run',
      providerLabel: options.provider ?? 'Example assistant',
      modelLabel: undefined,
      interfaceLabel: 'Consumer interface',
      groundingMode: 'UNKNOWN',
      locale: 'en',
      region: undefined,
      captureFrom: capturedAt,
      captureTo: capturedAt,
      conditions: 'Manual capture.',
      notes: undefined,
    },
    context,
  );
  const observationIds: string[] = [];
  const citationIds: string[] = [];
  for (const [index, answer] of answers.entries()) {
    const status = answer.status ?? 'COMPLETED';
    const answered = ['COMPLETED', 'REFUSAL', 'NO_ANSWER'].includes(status);
    const observation = addObservation(
      db,
      projectId,
      run.run.id,
      {
        queryId: set.queryIds[index % set.queryIds.length] ?? '',
        status,
        capturedAt,
        answerText: answered ? (answer.text ?? 'The artifact exists.') : undefined,
        errorNote: answered ? undefined : 'The capture failed.',
        citationCapture: (answer.citations ?? []).length > 0 ? 'CAPTURED' : 'NOT_SHOWN',
        contextNotes: undefined,
      },
      context,
    );
    observationIds.push(observation.id);
    for (const url of answer.citations ?? []) {
      citationIds.push(
        addCitation(
          db,
          projectId,
          run.run.id,
          observation.id,
          { url, title: undefined, snippet: undefined, targetOwned: false },
          context,
        ).id,
      );
    }
    if (answer.presence !== undefined) {
      recordObservationAssessment(
        db,
        projectId,
        run.run.id,
        observation.id,
        {
          dimension: 'PRESENCE',
          label: answer.presence as 'MENTIONED',
          rationale: 'Read the answer.',
          reviewer: 'Ram',
          attributionRole: undefined,
        },
        context,
      );
    }
  }
  if (options.finalize === true) {
    finalizeRun(db, projectId, run.run.id, context);
  }
  return { runId: run.run.id, observationIds, citationIds };
}

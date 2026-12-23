import {
  needsAttention,
  SOURCE_CHECK_OUTCOME_LABELS,
  type SourceCheckOutcome,
} from '../../core/sourceReview.ts';
import { statusBadge } from './components.ts';
import type { Html } from './html.ts';

export function sourceCheckBadge(outcome: SourceCheckOutcome): Html {
  const tone = outcome === 'UNCHANGED' ? 'good' : needsAttention(outcome) ? 'warn' : 'neutral';
  return statusBadge(SOURCE_CHECK_OUTCOME_LABELS[outcome], tone);
}

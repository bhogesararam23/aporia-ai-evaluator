/**
 * Plain word search over text already held in memory.
 *
 * SQLite's `LIKE` folds case for ASCII only, so "ÉCOLE" would not find "école". Matching here also ignores accents,
 * because a person searching for "Jose" expects to find "José".
 */

export const SEARCH_MAX_LENGTH = 200;

interface Folded {
  readonly text: string;
  /** For each folded character, the index in the original it came from. */
  readonly origin: readonly number[];
}

function fold(value: string): Folded {
  let text = '';
  const origin: number[] = [];
  let index = 0;
  for (const character of value) {
    const folded = character.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
    for (let unit = 0; unit < folded.length; unit += 1) {
      origin.push(index);
    }
    text += folded;
    index += character.length;
  }
  return { text, origin };
}

/** The words of a query. Every one must be found, in any order. */
export function searchWords(query: string): string[] {
  return [...new Set(fold(query.slice(0, SEARCH_MAX_LENGTH)).text.split(/\s+/))].filter(
    (word) => word !== '',
  );
}

export interface SearchExcerpt {
  /** Alternating plain and matched text; `match` marks the matched parts. */
  readonly parts: readonly { readonly text: string; readonly match: boolean }[];
}

const CONTEXT_CHARACTERS = 80;

/**
 * An excerpt around the first hit, or `null` unless every word occurs in the fields taken together.
 *
 * The fields are searched as one record so that a source title and its author can both match one query.
 */
export function matchRecord(
  fields: readonly string[],
  words: readonly string[],
): SearchExcerpt | null {
  if (words.length === 0) {
    return null;
  }
  const folded = fields.map(fold);
  if (!words.every((word) => folded.some((field) => field.text.includes(word)))) {
    return null;
  }
  const fieldIndex = folded.findIndex((field) => words.some((word) => field.text.includes(word)));
  const field = folded[fieldIndex];
  const original = fields[fieldIndex];
  if (field === undefined || original === undefined) {
    return null;
  }
  const ranges = words
    .flatMap((word) => occurrences(field, word, original.length))
    .sort((left, right) => left[0] - right[0]);
  const first = ranges[0]?.[0] ?? 0;
  const from = Math.max(0, first - CONTEXT_CHARACTERS);
  const to = Math.min(original.length, first + CONTEXT_CHARACTERS * 2);
  const parts: { text: string; match: boolean }[] = [];
  const add = (start: number, end: number, match: boolean): void => {
    if (end > start) {
      parts.push({ text: original.slice(start, end), match });
    }
  };
  let position = from;
  for (const [start, end] of ranges) {
    if (start >= to || end <= position) {
      continue;
    }
    add(position, Math.max(position, start), false);
    add(Math.max(position, start), Math.min(end, to), true);
    position = Math.min(end, to);
  }
  add(position, to, false);
  if (from > 0) {
    parts.unshift({ text: '…', match: false });
  }
  if (to < original.length) {
    parts.push({ text: '…', match: false });
  }
  return { parts };
}

function occurrences(field: Folded, word: string, length: number): [number, number][] {
  const found: [number, number][] = [];
  for (
    let index = field.text.indexOf(word);
    index !== -1;
    index = field.text.indexOf(word, index + word.length)
  ) {
    const start = field.origin[index] ?? 0;
    // The end is where the next original character starts, so an accent or a ligature is never cut in half.
    let next = index + word.length;
    const last = field.origin[next - 1] ?? start;
    while (next < field.origin.length && field.origin[next] === last) {
      next += 1;
    }
    found.push([start, field.origin[next] ?? length]);
  }
  return found;
}

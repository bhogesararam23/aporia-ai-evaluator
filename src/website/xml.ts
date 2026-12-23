/**
 * A small, bounded XML reader for sitemap files.
 *
 * It exists because the alternatives are worse: `parse5` parses HTML, which silently repairs the very mistakes a
 * sitemap reader has to report, and a general XML library would add a dependency and an entity expander. This
 * one refuses a DOCTYPE outright, so there is no external entity to fetch and nothing to expand, and it is
 * bounded in depth. It checks well-formedness of tags; it does not validate against a schema.
 */
export class XmlError extends Error {
  readonly line: number;

  constructor(message: string, line: number) {
    super(message);
    this.name = 'XmlError';
    this.line = line;
  }
}

export interface XmlElement {
  /** Local name, lower-cased, without its namespace prefix. */
  readonly name: string;
  /** Prefix as written, so `image:loc` is never mistaken for `loc`. */
  readonly prefix: string | null;
  readonly line: number;
  readonly children: readonly XmlElement[];
  /** Direct character data with entities decoded and surrounding space removed. */
  readonly text: string;
}

interface OpenElement {
  readonly rawName: string;
  readonly name: string;
  readonly prefix: string | null;
  readonly line: number;
  readonly children: XmlElement[];
  text: string;
}

const MAX_DEPTH = 32;
const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};
const TAG =
  /^<(\/?)([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)((?:\s+[^\s=<>/]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/;

function decodeEntities(value: string, line: number): string {
  return value.replace(/&([^;&\s]{0,12});?/g, (whole, name: string) => {
    if (whole.endsWith(';')) {
      const named = NAMED_ENTITIES[name];
      if (named !== undefined) {
        return named;
      }
      const numeric = /^#(?:x([0-9A-Fa-f]{1,6})|(\d{1,7}))$/.exec(name);
      if (numeric !== null) {
        const code = Number.parseInt(
          numeric[1] ?? numeric[2] ?? '',
          numeric[1] === undefined ? 10 : 16,
        );
        if (code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) {
          return String.fromCodePoint(code);
        }
      }
    }
    throw new XmlError('An "&" is not escaped. Write it as "&amp;".', line);
  });
}

export function parseXml(source: string): XmlElement {
  const text = source.replace(/^\uFEFF/, '');
  const stack: OpenElement[] = [];
  let root: XmlElement | null = null;
  let position = 0;
  let line = 1;

  // Remembered between tags. Searching afresh each time rescans the rest of a one-line file for every tag in it.
  let nextNewline = text.indexOf('\n');
  const advance = (end: number): void => {
    while (nextNewline !== -1 && nextNewline < end) {
      line += 1;
      nextNewline = text.indexOf('\n', nextNewline + 1);
    }
    position = end;
  };
  const skipTo = (terminator: string, what: string): number => {
    const end = text.indexOf(terminator, position);
    if (end === -1) {
      throw new XmlError(`${what} is never closed.`, line);
    }
    return end;
  };

  while (position < text.length) {
    const current = stack[stack.length - 1];
    if (text[position] !== '<') {
      const next = text.indexOf('<', position);
      const end = next === -1 ? text.length : next;
      const chunk = text.slice(position, end);
      if (current !== undefined) {
        current.text += decodeEntities(chunk, line);
      } else if (chunk.trim() !== '') {
        throw new XmlError('There is text outside the root element.', line);
      }
      advance(end);
    } else if (text.startsWith('<!--', position)) {
      advance(skipTo('-->', 'A comment') + 3);
    } else if (text.startsWith('<![CDATA[', position)) {
      const end = skipTo(']]>', 'A CDATA section');
      if (current === undefined) {
        throw new XmlError('There is text outside the root element.', line);
      }
      current.text += text.slice(position + 9, end);
      advance(end + 3);
    } else if (text.startsWith('<?', position)) {
      advance(skipTo('?>', 'A processing instruction') + 2);
    } else if (text.startsWith('<!', position)) {
      throw new XmlError('A DOCTYPE or other declaration is not accepted here.', line);
    } else {
      const close = skipTo('>', 'A tag') + 1;
      const match = TAG.exec(text.slice(position, close));
      const rawName = match?.[2];
      if (match === null || rawName === undefined) {
        throw new XmlError('A tag is not well formed.', line);
      }
      if (match[1] === '/') {
        const open = stack.pop();
        if (open === undefined || open.rawName !== rawName || match[3] !== '' || match[4] === '/') {
          throw new XmlError(
            open === undefined
              ? `</${rawName}> closes an element that was never opened.`
              : `</${rawName}> was found where </${open.rawName}> was expected.`,
            line,
          );
        }
        root = finish(open, stack, root);
      } else {
        if (stack.length === 0 && root !== null) {
          throw new XmlError('There is more than one root element.', line);
        }
        if (stack.length >= MAX_DEPTH) {
          throw new XmlError(`Elements are nested more than ${String(MAX_DEPTH)} deep.`, line);
        }
        const [left, right] = rawName.split(':');
        const open: OpenElement = {
          rawName,
          name: (right ?? left ?? '').toLowerCase(),
          prefix: right === undefined ? null : (left ?? null),
          line,
          children: [],
          text: '',
        };
        if (match[4] === '/') {
          root = finish(open, stack, root);
        } else {
          stack.push(open);
        }
      }
      advance(close);
    }
  }
  const unclosed = stack.pop();
  if (unclosed !== undefined) {
    throw new XmlError(`<${unclosed.rawName}> is never closed.`, unclosed.line);
  }
  if (root === null) {
    throw new XmlError('There is no root element.', line);
  }
  return root;
}

function finish(
  open: OpenElement,
  stack: readonly OpenElement[],
  root: XmlElement | null,
): XmlElement | null {
  const element: XmlElement = {
    name: open.name,
    prefix: open.prefix,
    line: open.line,
    children: open.children,
    text: open.text.trim(),
  };
  const parent = stack[stack.length - 1];
  if (parent === undefined) {
    return element;
  }
  parent.children.push(element);
  return root;
}

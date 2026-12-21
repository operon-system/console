export interface InlineTextSegment {
  code: boolean;
  text: string;
}

const INLINE_CODE_PATTERN = /`([^`\r\n]+)`/g;

/** Splits text on single-line backtick spans (`code`) without using HTML injection. */
export function parseInlineCode(input: string): InlineTextSegment[] {
  if (!input) return [];
  if (!input.includes('`')) return [{ code: false, text: input }];

  const segments: InlineTextSegment[] = [];
  INLINE_CODE_PATTERN.lastIndex = 0;
  let lastIndex = 0;
  let match = INLINE_CODE_PATTERN.exec(input);

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({ code: false, text: input.slice(lastIndex, match.index) });
    }
    const codeText = match[1];
    if (codeText !== undefined) {
      segments.push({ code: true, text: codeText });
    }
    lastIndex = match.index + match[0].length;
    match = INLINE_CODE_PATTERN.exec(input);
  }

  if (lastIndex < input.length) {
    segments.push({ code: false, text: input.slice(lastIndex) });
  }
  return segments;
}

import { describe, expect, it } from 'vitest';

import { parseInlineCode } from '../utils/inline-code';

describe('parseInlineCode', () => {
  it('returns plain text when no backticks exist', () => {
    expect(parseInlineCode('What is 2 + 2?')).toEqual([
      { code: false, text: 'What is 2 + 2?' },
    ]);
    expect(parseInlineCode('')).toEqual([]);
  });

  it('splits single and multiple inline code spans safely', () => {
    expect(
      parseInlineCode('So sánh `==` và `equals()` trên `String`!'),
    ).toEqual([
      { code: false, text: 'So sánh ' },
      { code: true, text: '==' },
      { code: false, text: ' và ' },
      { code: true, text: 'equals()' },
      { code: false, text: ' trên ' },
      { code: true, text: 'String' },
      { code: false, text: '!' },
    ]);
  });

  it('keeps unmatched backticks as plain text', () => {
    expect(parseInlineCode('Broken `span here')).toEqual([
      { code: false, text: 'Broken `span here' },
    ]);
  });
});

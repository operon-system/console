import { describe, expect, it } from 'vitest';

import {
  auditPackQuality,
  buildSupabaseHeaders,
  clamp,
  computeNextReview,
  isAnswerCorrect,
  isSafeImageDataUrl,
  isSafeLogo,
  isSafeSvgDataUrl,
  MAX_PACK_BYTES,
  normalizeDifficulty,
  normalizeMediaType,
  normalizePackComparisons,
  normalizePackLessons,
  normalizePackLogo,
  normalizePackTerms,
  normalizeQuestionType,
  normalizeSearchText,
  parseCsvRows,
  parseQuizCsvQuestions,
  parseQuizJsonQuestions,
  sanitizeQuestion,
  sliceHttpError,
  slugify,
  utf8ByteLength,
  validatePackQuestions,
  validateQuizPack,
} from '../index';

describe('validatePackQuestions', () => {
  it('accepts a well-formed pack and sanitizes it', () => {
    const res = validatePackQuestions([
      {
        correctIndices: [1],
        explanation: ' because ',
        options: [' A ', ' B '],
        points: 2,
        question: ' Pick one ',
        questionType: 'single answer',
      },
    ]);
    expect(res.errors).toEqual([]);
    expect(res.questions[0]?.options).toEqual(['A', 'B']);
    expect(res.questions[0]?.correctIndices).toEqual([1]);
    expect(res.questions[0]?.question).toBe('Pick one');
  });

  it('rejects empty correct answers instead of defaulting to option 1', () => {
    const res = validatePackQuestions([
      { correctIndices: [], options: ['A', 'B'], question: 'Q1' },
    ]);
    expect(res.questions).toEqual([]);
    expect(res.errors).toEqual([
      'question 1: at least one correct answer is required',
    ]);
  });

  it('rejects out-of-range indices, few options, duplicates and bad media', () => {
    const res = validatePackQuestions([
      { correctIndices: [5], options: ['A', 'B'], question: 'Q1' },
      { correctIndices: [0], options: ['A'], question: 'Q2' },
      { correctIndices: [0], options: ['A', 'B'], question: 'q1' },
      {
        correctIndices: [0],
        mediaContent: 'x'.repeat(70_000),
        mediaType: 'image_data',
        options: ['A', 'B'],
        question: 'Q3',
      },
    ]);
    expect(res.questions).toEqual([]);
    expect(res.errors).toEqual([
      'question 1: correctIndices must be integers between 0 and 1',
      'question 2: needs 2 to 5 options',
      'question 3: duplicate question text',
      'question 4: mediaContent exceeds 65536 characters',
    ]);
  });

  it('rejects unsafe image_data SVG and empty data URIs', () => {
    const res = validatePackQuestions([
      {
        correctIndices: [0],
        mediaContent: 'data:image/svg+xml,<svg onload=alert(1)></svg>',
        mediaType: 'image_data',
        options: ['A', 'B'],
        question: 'Q1',
      },
      {
        correctIndices: [0],
        mediaContent: 'data:image/png,',
        mediaType: 'image_data',
        options: ['A', 'B'],
        question: 'Q2',
      },
    ]);
    expect(res.errors).toEqual([
      'question 1: image_data mediaContent must be a safe data:image/ URI',
      'question 2: image_data mediaContent must be a safe data:image/ URI',
    ]);
  });

  it('allows a survey without explicit correct answers', () => {
    const res = validatePackQuestions([
      {
        options: ['A', 'B', 'C'],
        question: 'Rate all',
        questionType: 'survey',
      },
    ]);
    expect(res.errors).toEqual([]);
    expect(res.questions[0]?.correctIndices).toEqual([0, 1, 2]);
  });

  it('rejects an empty or non-array payload', () => {
    expect(validatePackQuestions([]).errors[0]).toContain('must not be empty');
    expect(validatePackQuestions('nope').errors[0]).toContain(
      'must be an array',
    );
  });

  it('enforces single-choice exact answer count, unique options/indices, media rules, and unknown fields', () => {
    const res = validatePackQuestions([
      { correctIndices: [0, 1], options: ['A', 'B'], question: 'Q1' },
      { correctIndices: [0], options: ['Same', 'same'], question: 'Q2' },
      {
        correctIndices: [0, 0],
        options: ['A', 'B'],
        question: 'Q3',
        questionType: 'multi',
      },
      {
        correctIndices: [0],
        mediaContent: 'https://example.com/a.png',
        mediaType: 'image_data',
        options: ['A', 'B'],
        question: 'Q4',
      },
      {
        correctIndex: [0],
        correctIndices: [0],
        options: ['A', 'B'],
        question: 'Q5',
      },
    ]);
    expect(res.errors).toEqual([
      'question 1: single choice must have exactly 1 correct answer',
      'question 2: duplicate options are not allowed',
      'question 3: duplicate correctIndices are not allowed',
      'question 4: image_data mediaContent must be a data:image/ URI',
      "question 5: unknown field 'correctIndex'",
    ]);
  });

  it('validates complete quiz pack metadata, expectedId, difficulty, and maxBytes', () => {
    const valid = validateQuizPack(
      {
        $schema: './quiz-pack.schema.json',
        category: 'math',
        difficulty: 'easy',
        id: 'math-g1',
        language: 'vi',
        published: true,
        questions: [
          { correctIndices: [0], options: ['1', '2'], question: '1+0?' },
        ],
        title: 'Math G1',
      },
      { expectedId: 'math-g1' },
    );
    expect(valid.id).toBe('math-g1');
    expect(valid.question_count).toBe(1);

    expect(() =>
      validateQuizPack(
        {
          id: 'math-g1',
          questions: [
            { correctIndices: [0], options: ['1', '2'], question: 'Q' },
          ],
          title: 'T',
        },
        { expectedId: 'other-id' },
      ),
    ).toThrow(/must match file name/);

    expect(() =>
      validateQuizPack({
        difficulty: 'insane',
        id: 'math-g1',
        questions: [
          { correctIndices: [0], options: ['1', '2'], question: 'Q' },
        ],
        title: 'T',
      }),
    ).toThrow(/difficulty/);

    expect(() =>
      validateQuizPack(
        {
          id: 'math-g1',
          questions: [
            { correctIndices: [0], options: ['1', '2'], question: 'Q' },
          ],
          title: 'T',
        },
        { maxBytes: 10 },
      ),
    ).toThrow(/exceeds 10 bytes/);
  });

  it('counts lessons, terms, comparisons, and logo in total UTF-8 byte budget', () => {
    const basePack = {
      id: 'budget-pack',
      questions: [{ correctIndices: [0], options: ['1', '2'], question: 'Q' }],
      title: 'Budget',
    };
    const baseBytes = utf8ByteLength(
      JSON.stringify(validateQuizPack(basePack)),
    );
    const richPack = {
      ...basePack,
      comparisons: [
        {
          columns: ['Left', 'Right'],
          rows: [{ a: 'A'.repeat(100), aspect: 'Size', b: 'B'.repeat(100) }],
          title: 'Compare',
        },
      ],
      lessons: [
        {
          id: 'lesson-1',
          summary: 'đ'.repeat(300),
          title: 'Lesson',
          topic: 'basics',
        },
      ],
      logo: `data:image/png;base64,${'A'.repeat(400)}`,
      terms: [{ definition: 'D'.repeat(200), term: 'Term 1' }],
    };
    const richBytes = utf8ByteLength(
      JSON.stringify(validateQuizPack(richPack)),
    );
    expect(richBytes).toBeGreaterThan(baseBytes + 1000);
    expect(() =>
      validateQuizPack(richPack, { maxBytes: baseBytes + 200 }),
    ).toThrow(new RegExp(`exceeds ${baseBytes + 200} bytes`));
  });

  it('validates and normalizes pack tags', () => {
    const base = {
      id: 'math-g9',
      questions: [{ correctIndices: [0], options: ['1', '2'], question: 'Q' }],
      title: 'T',
    };
    expect(validateQuizPack(base).tags).toEqual([]);
    expect(
      validateQuizPack({ ...base, tags: [' toan-lop-9 ', 'Ha-Noi'] }).tags,
    ).toEqual(['toan-lop-9', 'ha-noi']);

    expect(() => validateQuizPack({ ...base, tags: ['bad tag!'] })).toThrow(
      /Invalid tag/,
    );
    expect(() =>
      validateQuizPack({ ...base, tags: ['ha-noi', 'Ha-Noi'] }),
    ).toThrow(/Duplicate tag/);
    expect(() =>
      validateQuizPack({
        ...base,
        tags: Array.from({ length: 11 }, (_, i) => `tag-${i}`),
      }),
    ).toThrow(/at most 10/);
  });

  it('validates safe pack logos and rejects active SVG payloads', () => {
    const base = {
      id: 'java-logo',
      questions: [{ correctIndices: [0], options: ['1', '2'], question: 'Q' }],
      title: 'T',
    };
    expect(validateQuizPack(base).logo).toBe('');
    expect(validateQuizPack({ ...base, logo: '/logos/java.svg' }).logo).toBe(
      '/logos/java.svg',
    );
    const safeData =
      'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Ccircle%20r%3D%2210%22%2F%3E%3C%2Fsvg%3E';
    expect(validateQuizPack({ ...base, logo: safeData }).logo).toBe(safeData);

    expect(() =>
      validateQuizPack({
        ...base,
        logo: 'data:image/svg+xml;utf8,%3Csvg%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E%3C%2Fsvg%3E',
      }),
    ).toThrow(/disallowed active content/);
    const flaticonUrl =
      'https://cdn-icons-png.flaticon.com/512/5968/5968342.png';
    expect(validateQuizPack({ ...base, logo: flaticonUrl }).logo).toBe(
      flaticonUrl,
    );
    expect(() =>
      validateQuizPack({
        ...base,
        logo: 'https://evil.example/logo.svg',
      }),
    ).toThrow(/must be a \/logos\//);
    expect(() =>
      validateQuizPack({
        ...base,
        logo: 'https://cdn-icons-png.flaticon.com:8443/512/5968/5968342.png',
      }),
    ).toThrow(/must be a \/logos\//);
    expect(() =>
      validateQuizPack({
        ...base,
        logo: 'https://user:pass@cdn-icons-png.flaticon.com/512/5968/5968342.png',
      }),
    ).toThrow(/must be a \/logos\//);
    expect(() =>
      validateQuizPack({
        ...base,
        logo: `data:image/png;base64,${'a'.repeat(17_000)}`,
      }),
    ).toThrow(/exceeds/);
  });
});

describe('pack id families and SEO slug', () => {
  const base = (extra: Record<string, unknown>) => ({
    questions: [{ correctIndices: [0], options: ['1', '2'], question: 'Q' }],
    title: 'T',
    ...extra,
  });

  it('accepts alias slug, UUID v4 and 21-char nanoid ids', () => {
    expect(validateQuizPack(base({ id: 'java-core-vi' })).id).toBe(
      'java-core-vi',
    );
    const uuid = '3f2c1a4e-8b7d-4c6f-9a1e-2b3c4d5e6f70';
    expect(validateQuizPack(base({ id: uuid })).id).toBe(uuid);
    const nanoid = 'V1StGXR8_Z5jdHi6B-myT';
    expect(validateQuizPack(base({ id: nanoid })).id).toBe(nanoid);
    expect(() => validateQuizPack(base({ id: 'Bad_ID' }))).toThrow(
      /id must be/,
    );
  });

  it('validates and returns slug, and lets file name match slug for opaque ids', () => {
    const uuid = '3f2c1a4e-8b7d-4c6f-9a1e-2b3c4d5e6f70';
    const pack = validateQuizPack(
      base({ id: uuid, slug: 'java-core-tim-loi-vi' }),
      { expectedId: 'java-core-tim-loi-vi' },
    );
    expect(pack.slug).toBe('java-core-tim-loi-vi');
    expect(() =>
      validateQuizPack(base({ id: uuid, slug: 'Bad Slug' })),
    ).toThrow(/slug must be/);
    expect(() =>
      validateQuizPack(base({ id: uuid, slug: 'other-slug' }), {
        expectedId: 'java-core-tim-loi-vi',
      }),
    ).toThrow(/must match file name/);
  });
});

describe('normalize helpers and sanitizeQuestion', () => {
  it('normalizes question type, difficulty, and media type', () => {
    expect(normalizeQuestionType('MULTIPLE ANSWER')).toBe('multi');
    expect(normalizeQuestionType('multiple')).toBe('multi');
    expect(normalizeQuestionType('MULTI')).toBe('multi');
    expect(normalizeQuestionType('survey')).toBe('survey');
    expect(normalizeQuestionType('other')).toBe('single');
    expect(normalizeQuestionType()).toBe('single');

    expect(normalizeDifficulty('EASY')).toBe('easy');
    expect(normalizeDifficulty(' hard ')).toBe('hard');
    expect(normalizeDifficulty('invalid')).toBe('medium');

    expect(normalizeMediaType('CODE')).toBe('code');
    expect(normalizeMediaType('image')).toBe('image_data');
    expect(normalizeMediaType('image_data')).toBe('image_data');
    expect(normalizeMediaType('video')).toBe('none');
  });

  it('clamps numbers, strips Vietnamese diacritics, and slugifies', () => {
    expect(clamp(5, 1, 10)).toBe(5);
    expect(clamp(-2, 1, 10)).toBe(1);
    expect(clamp(20, 1, 10)).toBe(10);
    expect(normalizeSearchText('  Đề thi Toán lớp 1  ')).toBe(
      'de thi toan lop 1',
    );
    expect(slugify('Đề thi Toán lớp 1!')).toBe('de-thi-toan-lop-1');
    expect(slugify('---', 60, 'quiz')).toBe('quiz');
    expect(slugify('abcdef-ghijk', 7)).toBe('abcdef');
  });

  it('sanitizes question bounds, option limits, deduplicated indices, and optional metadata', () => {
    const q = sanitizeQuestion({
      analogy: '  like a box  ',
      correctIndices: [2, 2, -1, 99, 1],
      durationSeconds: 5,
      explanation: '  reason  ',
      hint: '  check  ',
      level: ' apply ',
      mediaContent: '  x = 1  ',
      mediaType: 'code',
      optionExplanations: { '0': 'nope' },
      options: [' A ', '', 'B', 'C', 'D', 'E', 'F'],
      points: 99,
      question: '  Q?  ',
      questionType: 'multiple',
      topic: ' basics ',
      trace: [{ line: 1, note: 'init' }],
    });
    expect(q).toEqual({
      analogy: 'like a box',
      correctIndices: [1, 2],
      durationSeconds: 10,
      explanation: 'reason',
      hint: 'check',
      level: 'apply',
      mediaContent: 'x = 1',
      mediaType: 'code',
      optionExplanations: { '0': 'nope' },
      options: ['A', 'B', 'C', 'D', 'E'],
      points: 20,
      question: 'Q?',
      questionType: 'multi',
      topic: 'basics',
      trace: [{ line: 1, note: 'init' }],
    });
  });
});

describe('csv and json parsing', () => {
  it('parses CSV rows with BOM, CRLF, quoted multiline cells, escaped quotes, and unclosed quotes', () => {
    const bomCrlf =
      '\uFEFFHeader 1,Header 2\r\n"Line 1\nLine 2","Say ""Hi"""\r\n\r\nA,B';
    expect(parseCsvRows(bomCrlf)).toEqual([
      ['Header 1', 'Header 2'],
      ['Line 1\nLine 2', 'Say "Hi"'],
      ['A', 'B'],
    ]);
    expect(parseCsvRows('A,B\n"unclosed,value')).toEqual([
      ['A', 'B'],
      ['unclosed,value'],
    ]);
  });

  it('parses quiz CSV with case-insensitive data:image/ URIs and rejects invalid CSV', () => {
    const csv = [
      'Question,Option 1,Option 2,Correct Answer,Question Media,Explanation',
      'What image?,A,B,2,"DATA:IMAGE/PNG;base64,iVBORw0KGgo=",Look closely',
    ].join('\n');
    const questions = parseQuizCsvQuestions(csv);
    expect(questions[0]?.mediaType).toBe('image_data');
    expect(questions[0]?.correctIndices).toEqual([1]);

    const unsafeCsv = [
      'Question,Option 1,Option 2,Correct Answer,Question Media',
      'Bad?,A,B,1,"data:image/svg+xml,<svg><script>alert(1)</script></svg>"',
    ].join('\n');
    expect(() => parseQuizCsvQuestions(unsafeCsv)).toThrow(/unsafe or invalid/);
    expect(() => parseQuizCsvQuestions('Question,Option 1\n')).toThrow(
      /header row/,
    );
    expect(() =>
      parseQuizCsvQuestions('Question,Option 1,Option 2\nQ1,Only one,'),
    ).toThrow(/fewer than 2/);
  });

  it('validates JSON quiz questions strictly', () => {
    expect(() =>
      parseQuizJsonQuestions('{"question":"Q","options":["A","B"]}'),
    ).toThrow(/expected an array/);
    expect(() => parseQuizJsonQuestions('[["not","object"]]')).toThrow(
      /must be a JSON object/,
    );
    expect(() =>
      parseQuizJsonQuestions('[{"question":"Q","options":["A",123]}]'),
    ).toThrow(/option must be a string/);
    expect(() =>
      parseQuizJsonQuestions(
        '[{"question":"Q","options":["A","B"],"mediaType":"image_data","mediaContent":"data:image/svg+xml,<svg onload=alert(1)>"}]',
      ),
    ).toThrow(/safe data:image\//);
    expect(() =>
      parseQuizJsonQuestions(
        '[{"question":"Q","options":["A","B"],"mediaContent":"javascript:alert(1)"}]',
      ),
    ).toThrow(/safe data:image\//);
    const codeQ = parseQuizJsonQuestions(
      String.raw`[{"question":"Q","options":["A","B"],"mediaType":"code","mediaContent":"fetch(\"https://example.com\")"}]`,
    );
    expect(codeQ).toHaveLength(1);
  });
});

describe('grading and spaced review', () => {
  it('deduplicates selections/keys and rejects empty expected keys for non-survey', () => {
    expect(
      isAnswerCorrect(
        { correctIndices: [1, 1], questionType: 'single' },
        [1, 1],
      ),
    ).toBe(true);
    expect(
      isAnswerCorrect({ correctIndices: [], questionType: 'single' }, []),
    ).toBe(false);
    expect(
      isAnswerCorrect(
        { correctIndices: [0, 2], questionType: 'multi' },
        [2, 0, 2],
      ),
    ).toBe(true);
    expect(
      isAnswerCorrect({ correctIndices: [], questionType: 'survey' }, [0, 0]),
    ).toBe(true);
    expect(
      isAnswerCorrect({ correctIndices: [], questionType: 'survey' }, []),
    ).toBe(false);
  });

  it('computes next review intervals matching quiz-repo rules', () => {
    const now = '2026-01-01T00:00:00.000Z';
    expect(computeNextReview(0, false, now)).toEqual({
      lastReviewedAt: now,
      nextReviewAt: '2026-01-02T00:00:00.000Z',
      wrongCount: 1,
    });
    expect(computeNextReview(1, true, now)).toEqual({
      lastReviewedAt: now,
      nextReviewAt: null,
      wrongCount: 0,
    });
    expect(computeNextReview(3, true, now)).toEqual({
      lastReviewedAt: now,
      nextReviewAt: '2026-01-04T00:00:00.000Z',
      wrongCount: 2,
    });
  });
});

describe('logo and image data URI security', () => {
  const b64 = (text: string) => btoa(text);

  it('blocks base64 whitespace bypasses, empty bodies, entities, active SVG tags, external refs, and CSS loaders', () => {
    const safeSvg = `data:image/svg+xml;base64 ;charset=utf-8,${b64('<svg xmlns="http://www.w3.org/2000/svg"><use href="#icon"/><circle r="5"/></svg>')}`;
    expect(isSafeSvgDataUrl(safeSvg)).toBe(true);
    expect(isSafeImageDataUrl(safeSvg)).toBe(true);
    expect(isSafeLogo(safeSvg)).toBe(true);
    expect(isSafeLogo('/logos/java.svg')).toBe(true);
    expect(isSafeLogo('')).toBe(false);

    const payloads = [
      `data:image/svg+xml;base64 ,${b64('<svg><script>alert(1)</script></svg>')}`,
      `data:image/svg+xml;base64;charset=utf-8,${b64('<svg><foreignObject></foreignObject></svg>')}`,
      'data:image/png,',
      'data:image/svg+xml,',
      'data:image/svg+xml;utf8,<svg><a href="https://evil.example"><text>x</text></a></svg>',
      'data:image/svg+xml;utf8,<svg><animate attributeName="x" from="0" to="1"/></svg>',
      'data:image/svg+xml;utf8,<svg><set attributeName="fill" to="red"/></svg>',
      'data:image/svg+xml;utf8,<svg><use href="https://evil.example/sprite.svg#a"/></svg>',
      'data:image/svg+xml;utf8,<svg><image xlink:href="https://evil.example/a.png"/></svg>',
      'data:image/svg+xml;utf8,<svg><style>@import "https://evil.example/a.css";</style></svg>',
      'data:image/svg+xml;utf8,<svg style="fill:url(https://evil.example/x)"/>',
      'data:image/svg+xml;utf8,<svg><rect fill="&#106;avascript:alert(1)"/></svg>',
      'data:image/svg+xml;utf8,<svg><rect fill="&#x6a;avascript:alert(1)"/></svg>',
      'data:image/svg+xml;utf8,<svg><rect fill="javascript&colon;alert(1)"/></svg>',
      'data:image/svg+xml;utf8,<svg><rect fill="&amp;#106;avascript:alert(1)"/></svg>',
    ];

    for (const payload of payloads) {
      expect(isSafeImageDataUrl(payload)).toBe(false);
      expect(isSafeLogo(payload)).toBe(false);
      expect(() => normalizePackLogo(payload)).toThrow(/logo/);
    }
  });
});

describe('learning content validators', () => {
  it('validates lessons, terms, and comparisons including column maxLength and row allowlist', () => {
    expect(
      normalizePackLessons([
        {
          id: 'intro',
          summary: 'Summary',
          terms: ['class'],
          title: 'Intro',
          topic: 'oop',
        },
      ]),
    ).toHaveLength(1);
    expect(() =>
      normalizePackLessons([
        { id: 'intro', summary: 'A', title: 'T', topic: 'oop' },
        { id: 'intro', summary: 'B', title: 'T2', topic: 'oop' },
      ]),
    ).toThrow(/duplicate id/);

    expect(
      normalizePackTerms([{ definition: 'Def', term: 'JVM', topic: 'jvm' }]),
    ).toHaveLength(1);
    expect(() =>
      normalizePackTerms([{ definition: 'Def', extra: true, term: 'JVM' }]),
    ).toThrow(/unknown field 'extra'/);

    expect(
      normalizePackComparisons([
        {
          columns: ['Stack', 'Heap'],
          rows: [{ a: 'Fast', aspect: 'Speed', b: 'Flexible' }],
          title: 'Memory',
        },
      ]),
    ).toHaveLength(1);
    expect(() =>
      normalizePackComparisons([
        {
          columns: ['A'.repeat(61), 'Heap'],
          rows: [{ a: '1', aspect: 'Aspect', b: '2' }],
          title: 'Too long column',
        },
      ]),
    ).toThrow(/columns\[0\] must be at most 60 chars/);
    expect(() =>
      normalizePackComparisons([
        {
          columns: ['Stack', 'Heap'],
          rows: [{ a: '1', aspect: 'Aspect', b: '2', note: 'nope' }],
          title: 'Bad row field',
        },
      ]),
    ).toThrow(/row 1 unknown field 'note'/);
  });
});

describe('hub-contract helpers', () => {
  it('measures UTF-8 bytes, builds Supabase headers, and slices HTTP errors', () => {
    expect(MAX_PACK_BYTES).toBe(400_000);
    expect(utf8ByteLength('đ')).toBe(2);
    expect(
      buildSupabaseHeaders({ apiKey: 'k', prefer: 'return=minimal' }),
    ).toEqual({
      apikey: 'k',
      Authorization: 'Bearer k',
      Prefer: 'return=minimal',
    });
    expect(sliceHttpError(500, `  ${'x'.repeat(20)}  `, 5)).toBe(
      'HTTP 500: xxxxx',
    );
    expect(sliceHttpError(404, '   ')).toBe('HTTP 404');
  });
});

describe('auditPackQuality', () => {
  it('flags missing logo, raw markdown/HTML, short explanations, answer skew, and longest-option giveaway', () => {
    const questions = Array.from({ length: 10 }, (_, i) => ({
      correctIndices: [0],
      durationSeconds: 60,
      explanation:
        i === 0 ? 'Too short.' : `Explanation detail for item ${i + 1}.`,
      mediaContent: '',
      mediaType: 'none' as const,
      options: [
        'Clearly the longest correct option text',
        'Short A',
        'Short B',
        'Short C',
      ],
      points: 1,
      question: i === 1 ? 'Use **bold** and <b>tag</b>?' : `Question ${i + 1}?`,
      questionType: 'single' as const,
    }));
    const warnings = auditPackQuality({ logo: '', questions });
    expect(warnings).toContain('pack: missing logo');
    expect(warnings).toContain('question 1: explanation shorter than 15 chars');
    expect(warnings).toContain('question 2: raw markdown bold in question');
    expect(warnings).toContain('question 2: raw HTML tag in question');
    expect(warnings).toContain(
      'pack: answer index 0 skew (10/10 single-choice questions)',
    );
    expect(warnings).toContain(
      'pack: longest-option giveaway (10/10 single-choice questions)',
    );
  });
});

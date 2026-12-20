import { describe, expect, it } from 'vitest';

import { validatePackQuestions, validateQuizPack } from '../logic';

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
    expect(() =>
      validateQuizPack({
        ...base,
        logo: 'https://evil.example/logo.svg',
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

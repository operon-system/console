import { describe, expect, it } from 'vitest';

import { validatePackQuestions } from '../logic';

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
});

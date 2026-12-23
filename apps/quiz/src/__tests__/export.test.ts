import type { QuizDetailRecord } from '@operon/quiz-core';

import { validateQuizPack } from '@operon/quiz-core';

import { describe, expect, it } from 'vitest';

import { buildQuizJson } from '../utils/export';

const SAMPLE_QUIZ: QuizDetailRecord = {
  category: 'java',
  createdAt: '2026-12-20T00:00:00.000Z',
  description: 'Round-trip export check',
  difficulty: 'medium',
  id: 'quiz-exp-1',
  language: 'en',
  logo: '/logos/java.svg',
  questions: [
    {
      correctIndices: [0, 2],
      durationSeconds: 45,
      explanation: 'Both A, "quoted" and C are right.',
      id: 'q1',
      mediaContent: 'System.out.println("hi");',
      mediaType: 'code',
      options: ['Alpha, one', 'Beta', 'Gamma', 'Delta'],
      orderNo: 0,
      points: 2,
      question: 'Pick "valid" options',
      questionType: 'multi',
      quizId: 'quiz-exp-1',
      trace: [{ line: 1, note: 'Prints hi.' }],
      wrongCount: 0,
    },
  ],
  source: 'manual',
  tags: ['java'],
  title: 'Java Export Test',
  updatedAt: '2026-12-20T00:00:00.000Z',
  workspaceId: 'ws_default',
};

describe('quiz JSON export helper', () => {
  it('builds valid JSON pack preserving metadata, code trace, and questions', () => {
    const raw = JSON.parse(buildQuizJson(SAMPLE_QUIZ)) as Record<
      string,
      unknown
    >;
    const validated = validateQuizPack(raw, { expectedId: 'quiz-exp-1' });
    expect(validated.title).toBe('Java Export Test');
    expect(validated.category).toBe('java');
    expect(validated.logo).toBe('/logos/java.svg');
    expect(validated.tags).toEqual(['java']);
    expect(validated.questions).toHaveLength(1);
    expect(validated.questions[0]?.mediaType).toBe('code');
    expect(validated.questions[0]?.trace).toEqual([
      { line: 1, note: 'Prints hi.' },
    ]);
  });
});

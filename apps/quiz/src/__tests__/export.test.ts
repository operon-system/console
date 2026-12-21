import type { QuizDetailRecord } from '@operon/quiz-core';

import { parseQuizCsvQuestions } from '@operon/quiz-core';

import { describe, expect, it } from 'vitest';

import { buildQuizCsv, buildQuizJson } from '../utils/export';

const SAMPLE_QUIZ: QuizDetailRecord = {
  category: 'java',
  createdAt: '2026-12-20T00:00:00.000Z',
  description: 'Round-trip export check',
  difficulty: 'medium',
  id: 'quiz-exp-1',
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
      wrongCount: 0,
    },
  ],
  source: 'manual',
  tags: ['java'],
  title: 'Java Export Test',
  updatedAt: '2026-12-20T00:00:00.000Z',
  workspaceId: 'ws_default',
};

describe('quiz CSV/JSON export helper', () => {
  it('round-trips RFC-4180 CSV with quotes, commas, code, and multi answers', () => {
    const csv = buildQuizCsv(SAMPLE_QUIZ);
    const parsed = parseQuizCsvQuestions(csv);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.question).toBe('Pick "valid" options');
    expect(parsed[0]?.questionType).toBe('multi');
    expect(parsed[0]?.correctIndices).toEqual([0, 2]);
    expect(parsed[0]?.options[0]).toBe('Alpha, one');
    expect(parsed[0]?.mediaType).toBe('code');
    expect(parsed[0]?.mediaContent).toBe('System.out.println("hi");');
    expect(parsed[0]?.explanation).toBe('Both A, "quoted" and C are right.');
  });

  it('builds valid JSON preserving metadata and questions', () => {
    const json = JSON.parse(buildQuizJson(SAMPLE_QUIZ)) as {
      category: string;
      logo: string;
      questions: unknown[];
      tags: string[];
      title: string;
    };
    expect(json.title).toBe('Java Export Test');
    expect(json.category).toBe('java');
    expect(json.logo).toBe('/logos/java.svg');
    expect(json.tags).toEqual(['java']);
    expect(json.questions).toHaveLength(1);
  });

  it('guards CSV formula injection while preserving signed numbers', () => {
    const csv = buildQuizCsv({
      ...SAMPLE_QUIZ,
      questions: [
        {
          correctIndices: [0],
          durationSeconds: 30,
          explanation: '\tindented',
          id: 'q-formula',
          mediaContent: '',
          mediaType: 'none',
          options: ['-5', '+3', '=SUM(A1:A2)', '@cmd', '-cmd|calc'],
          orderNo: 0,
          points: 1,
          question: '+1+1',
          questionType: 'single',
          quizId: 'quiz-exp-1',
          wrongCount: 0,
        },
      ],
    });
    const row = csv.split('\n')[1] ?? '';
    expect(row).toContain("'+1+1");
    expect(row).toContain(',-5,');
    expect(row).toContain(',+3,');
    expect(row).toContain("'=SUM(A1:A2)");
    expect(row).toContain("'@cmd");
    expect(row).toContain("'-cmd|calc");
    expect(row).toContain("'\tindented");
  });
});

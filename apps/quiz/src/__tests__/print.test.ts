import type { QuizDetailRecord } from '@operon/quiz-core';

import { describe, expect, it } from 'vitest';

import { buildWorksheetHtml } from '../utils/print';

const QUIZ: QuizDetailRecord = {
  category: 'toan-lop-1',
  createdAt: '2026-12-20T00:00:00.000Z',
  description: 'Check <b>escape</b>',
  difficulty: 'easy',
  id: 'quiz-print-1',
  questions: [
    {
      correctIndices: [1],
      durationSeconds: 45,
      explanation: '2 + 2 = 4',
      id: 'q1',
      mediaContent: '',
      mediaType: 'none',
      options: ['3', '4', '5', '6'],
      orderNo: 0,
      points: 1,
      question: 'What is 2 + 2? <script>alert(1)</script>',
      questionType: 'single',
      quizId: 'quiz-print-1',
      wrongCount: 0,
    },
    {
      correctIndices: [0],
      durationSeconds: 45,
      explanation: 'Capital is Hanoi',
      id: 'q2',
      mediaContent: '',
      mediaType: 'none',
      options: ['Hanoi', 'Hue', 'Saigon', 'Danang'],
      orderNo: 1,
      points: 1,
      question: 'Capital of Vietnam?',
      questionType: 'single',
      quizId: 'quiz-print-1',
      wrongCount: 0,
    },
  ],
  source: 'manual',
  tags: ['lop-1'],
  title: 'Worksheet Test',
  updatedAt: '2026-12-20T00:00:00.000Z',
  workspaceId: 'ws_default',
};

describe('printable A4 worksheet helper', () => {
  it('escapes HTML safely and generates multiple deterministic paper codes with answer key', () => {
    const html = buildWorksheetHtml(QUIZ, {
      codeCount: 2,
      includeAnswerKey: true,
      includeExplanations: true,
      labels: {
        answerKey: 'Answer key',
        className: 'Class',
        date: 'Date',
        examCode: 'Code',
        explanation: 'Explanation',
        fullName: 'Full name',
        score: 'Score',
      },
      shuffleOptions: true,
      shuffleQuestions: true,
      startingCode: 101,
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Code: <strong>101</strong>');
    expect(html).toContain('Code: <strong>102</strong>');
    expect(html).toContain('Answer key (Code 101)');
    expect(html).toContain('2 + 2 = 4');
  });
});

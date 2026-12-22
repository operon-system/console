import type { QuizDetailRecord } from '@operon/quiz-core';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildWorksheetHtml, openPrintWorksheet } from '../utils/print';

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
    expect(html).toContain('<html lang="vi">');
    expect(html).toContain('Content-Security-Policy');
  });

  it('honors custom lang, guards non-finite startingCode, truncates by code point, and filters image_data safely', () => {
    const [firstQuestion, secondQuestion] = QUIZ.questions;
    if (!firstQuestion || !secondQuestion) {
      throw new Error('expected two fixture questions');
    }
    const html = buildWorksheetHtml(
      {
        ...QUIZ,
        questions: [
          {
            ...firstQuestion,
            id: 'q-img',
            mediaContent: 'data:image/png;base64,AAAA',
            mediaType: 'image_data',
            question: `${'a'.repeat(71)}😀rest`,
          },
          {
            ...secondQuestion,
            id: 'q-bad-img',
            mediaContent: 'data:image/svg+xml,<svg onload=alert(1)></svg>',
            mediaType: 'image_data',
          },
        ],
      },
      {
        codeCount: Number.NaN,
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
        lang: 'en',
        shuffleOptions: false,
        shuffleQuestions: false,
        startingCode: Number.NaN,
      },
    );
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('Code: <strong>101</strong>');
    expect(html).toContain('src="data:image/png;base64,AAAA"');
    expect(html).not.toContain('onload=alert(1)');
    expect(html).toContain(`${'a'.repeat(71)}😀:`);
    expect(html).not.toContain('rest:');
  });

  it('renders single backtick spans as escaped inline code tags', () => {
    const [firstQuestion] = QUIZ.questions;
    if (!firstQuestion) {
      throw new Error('expected fixture question');
    }
    const html = buildWorksheetHtml(
      {
        ...QUIZ,
        questions: [
          {
            ...firstQuestion,
            explanation: 'Use `Objects.equals(a, b)` instead of `==`.',
            options: ['`<script>`', '`equals()`', '`==`', 'None'],
            question: 'Which compares `String` content?',
          },
        ],
      },
      {
        codeCount: 1,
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
        shuffleOptions: false,
        shuffleQuestions: false,
        startingCode: 101,
      },
    );
    expect(html).toContain('<code class="inline-code">String</code>');
    expect(html).toContain('<code class="inline-code">equals()</code>');
    expect(html).toContain(
      '<code class="inline-code">Objects.equals(a, b)</code>',
    );
    expect(html).toContain('<code class="inline-code">&lt;script&gt;</code>');
    expect(html).not.toContain('`String`');
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('sandboxes the print iframe and removes it on afterprint', () => {
    vi.useFakeTimers();
    const ok = openPrintWorksheet(QUIZ, {
      codeCount: 1,
      includeAnswerKey: false,
      includeExplanations: false,
      labels: {
        answerKey: 'Answer key',
        className: 'Class',
        date: 'Date',
        examCode: 'Code',
        explanation: 'Explanation',
        fullName: 'Full name',
        score: 'Score',
      },
      shuffleOptions: false,
      shuffleQuestions: false,
      startingCode: 101,
    });
    expect(ok).toBe(true);
    const iframe = document.body.querySelector('iframe');
    expect(iframe?.getAttribute('sandbox')).toBe(
      'allow-same-origin allow-modals',
    );
    const win = iframe?.contentWindow;
    if (!win) throw new Error('missing iframe window');
    const printMock = vi.fn();
    Object.defineProperty(win, 'print', {
      configurable: true,
      value: printMock,
    });
    vi.advanceTimersByTime(150);
    expect(printMock).toHaveBeenCalledTimes(1);
    win.dispatchEvent(new Event('afterprint'));
    expect(document.body.querySelector('iframe')).toBeNull();
  });
});

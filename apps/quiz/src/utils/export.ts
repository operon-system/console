import type { QuizDetailRecord } from '@operon/quiz-core';

import { slugify } from '@operon/quiz-core';

import { downloadTextFile } from './download';

export { downloadTextFile } from './download';

const CSV_HEADER =
  'Question Text,Question Type,Points,Option 1,Option 2,Option 3,Option 4,Option 5,Correct Answer,Question Media,Option Media,Resource';
const PLAIN_NUMBER_RE = /^[+-]?\d+(\.\d+)?$/;

/** Prefixes spreadsheet formula triggers while preserving signed numeric literals like -5 or +3. */
function neutralizeCsvFormula(value: string): string {
  if (!value) return value;
  const first = value[0];
  if (first === '=' || first === '@' || first === '\t' || first === '\r') {
    return `'${value}`;
  }
  if ((first === '+' || first === '-') && !PLAIN_NUMBER_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

function escapeCsvCell(value: string): string {
  const safe = neutralizeCsvFormula(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function toCsvQuestionType(type: string): string {
  if (type === 'multi') return 'multiple answer';
  if (type === 'survey') return 'survey';
  return 'single answer';
}

export function buildQuizCsv(quiz: QuizDetailRecord): string {
  const lines = [CSV_HEADER];
  for (const q of quiz.questions) {
    const opts = [0, 1, 2, 3, 4].map((idx) => q.options[idx] ?? '');
    const correct = q.correctIndices.map((idx) => idx + 1).join('|');
    const media = q.mediaType === 'code' ? q.mediaContent : '';
    const row = [
      q.question,
      toCsvQuestionType(q.questionType),
      String(q.points || 1),
      ...opts,
      correct,
      media,
      '',
      q.explanation ?? '',
    ];
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  return lines.join('\n');
}

export function buildQuizJson(quiz: QuizDetailRecord): string {
  return JSON.stringify(
    {
      category: quiz.category,
      description: quiz.description,
      difficulty: quiz.difficulty,
      logo: quiz.logo ?? '',
      questions: quiz.questions.map((q) => ({
        correctIndices: q.correctIndices,
        durationSeconds: q.durationSeconds,
        explanation: q.explanation,
        mediaContent: q.mediaContent,
        mediaType: q.mediaType,
        options: q.options,
        points: q.points,
        question: q.question,
        questionType: q.questionType,
      })),
      tags: quiz.tags ?? [],
      title: quiz.title,
    },
    null,
    2,
  );
}

export function exportQuizFile(
  quiz: QuizDetailRecord,
  format: 'csv' | 'json',
): void {
  const base = slugify(quiz.title, 60, 'quiz');
  if (format === 'csv') {
    downloadTextFile(
      `${base}.csv`,
      `\uFEFF${buildQuizCsv(quiz)}`,
      'text/csv;charset=utf-8',
    );
    return;
  }
  downloadTextFile(
    `${base}.json`,
    buildQuizJson(quiz),
    'application/json;charset=utf-8',
  );
}

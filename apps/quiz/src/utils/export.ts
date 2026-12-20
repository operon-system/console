import type { QuizDetailRecord } from '@operon/quiz-core';

const CSV_HEADER =
  'Question Text,Question Type,Points,Option 1,Option 2,Option 3,Option 4,Option 5,Correct Answer,Question Media,Option Media,Resource';

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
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

function slugifyFilename(title: string): string {
  const slug = title
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll(/[\u0110\u0111]/g, 'd')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'quiz';
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportQuizFile(
  quiz: QuizDetailRecord,
  format: 'csv' | 'json',
): void {
  const base = slugifyFilename(quiz.title);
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

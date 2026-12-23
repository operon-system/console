import type { QuizDetailRecord } from '@operon/quiz-core';

import { slugify } from '@operon/quiz-core';

import { downloadTextFile } from './download';

export { downloadTextFile } from './download';

function serializeMediaFields(
  q: QuizDetailRecord['questions'][number],
): Record<string, unknown> {
  if (q.mediaType === 'code') {
    return {
      mediaContent: q.mediaContent,
      mediaType: 'code',
      ...(q.trace?.length ? { trace: q.trace } : {}),
    };
  }
  if (q.mediaType === 'image_data') {
    return { mediaContent: q.mediaContent, mediaType: 'image_data' };
  }
  return {};
}

/** Exports a quiz as a clean JSON pack object compatible with the single JSON importer. */
export function buildQuizJson(quiz: QuizDetailRecord): string {
  const slug = slugify(quiz.title, 60, 'quiz');
  return JSON.stringify(
    {
      category: quiz.category,
      description: quiz.description,
      difficulty: quiz.difficulty,
      id: quiz.id,
      ...(quiz.language ? { language: quiz.language } : {}),
      ...(quiz.logo ? { logo: quiz.logo } : {}),
      questions: quiz.questions.map((q) => ({
        ...(q.analogy ? { analogy: q.analogy } : {}),
        correctIndices: q.correctIndices,
        durationSeconds: q.durationSeconds,
        explanation: q.explanation,
        ...(q.hint ? { hint: q.hint } : {}),
        ...(q.level ? { level: q.level } : {}),
        ...serializeMediaFields(q),
        options: q.options,
        ...(q.optionExplanations
          ? { optionExplanations: q.optionExplanations }
          : {}),
        points: q.points,
        question: q.question,
        questionType: q.questionType,
        ...(q.topic ? { topic: q.topic } : {}),
      })),
      slug,
      tags: quiz.tags ?? [],
      title: quiz.title,
    },
    null,
    2,
  );
}

export function exportQuizFile(quiz: QuizDetailRecord): void {
  const base = slugify(quiz.title, 60, 'quiz');
  downloadTextFile(
    `${base}.json`,
    buildQuizJson(quiz),
    'application/json;charset=utf-8',
  );
}

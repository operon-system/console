import type { UpsertQuizQuestionInput } from '@operon/quiz-core';

import {
  parseQuizCsvQuestions,
  parseQuizJsonQuestions,
} from '@operon/quiz-core';

import enQuizLocale from '../locales/langs/en-US/quiz.json';
import viQuizLocale from '../locales/langs/vi-VN/quiz.json';

export const SAMPLE_CSV_PATH = '/templates/quiz-sample.csv';
export const DEFAULT_PUBLIC_ORIGIN = 'https://quiz.tuquet.com';

export type ImportFormat = 'csv' | 'json';
export type PromptDifficulty = 'easy' | 'hard' | 'medium' | 'mixed';
export type PromptLanguage = 'en' | 'vi';

export interface ImportPreviewResult {
  count: number;
  error: null | string;
  multiCount: number;
  sample: UpsertQuizQuestionInput[];
  singleCount: number;
  surveyCount: number;
}

export interface AiCsvPromptOptions {
  count: number;
  difficulty: PromptDifficulty;
  language: PromptLanguage;
  sampleUrl: string;
  topic: string;
}

export function getSampleCsvUrl(origin?: string): string {
  const base =
    origin ??
    (globalThis.location?.origin && globalThis.location.origin !== 'null'
      ? globalThis.location.origin
      : DEFAULT_PUBLIC_ORIGIN);
  return new URL(SAMPLE_CSV_PATH, base).toString();
}

/** Strips outer markdown code fences (e.g. ```csv ... ```) when users paste directly from AI chats. */
export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:csv|json|text|txt)?\s*\r?\n([\s\S]*?)\r?\n?```$/i.exec(
    trimmed,
  );
  return match?.[1] ? match[1].trim() : trimmed;
}

/** Detects CSV vs JSON only when the pasted text matches a clear structural prefix. */
export function detectImportFormat(raw: string): ImportFormat | null {
  const cleaned = stripCodeFences(raw);
  if (!cleaned) return null;
  if (cleaned.startsWith('[')) return 'json';
  const firstLine = cleaned.split(/\r?\n/, 1)[0]?.toLowerCase() ?? '';
  if (
    firstLine.includes(',') &&
    (firstLine.includes('question') || firstLine.includes('option 1'))
  ) {
    return 'csv';
  }
  return null;
}

export function previewImportContent(
  raw: string,
  format: ImportFormat,
): ImportPreviewResult {
  const cleaned = stripCodeFences(raw);
  if (!cleaned) {
    return {
      count: 0,
      error: null,
      multiCount: 0,
      sample: [],
      singleCount: 0,
      surveyCount: 0,
    };
  }
  try {
    const questions =
      format === 'json'
        ? parseQuizJsonQuestions(cleaned)
        : parseQuizCsvQuestions(cleaned);
    let singleCount = 0;
    let multiCount = 0;
    let surveyCount = 0;
    for (const q of questions) {
      const t = (q.questionType ?? 'single').toLowerCase();
      if (t === 'multi' || t === 'multiple' || t === 'multiple answer') {
        multiCount += 1;
      } else if (t === 'survey') {
        surveyCount += 1;
      } else {
        singleCount += 1;
      }
    }
    return {
      count: questions.length,
      error: null,
      multiCount,
      sample: questions.slice(0, 3),
      singleCount,
      surveyCount,
    };
  } catch (error) {
    return {
      count: 0,
      error: error instanceof Error ? error.message : String(error),
      multiCount: 0,
      sample: [],
      singleCount: 0,
      surveyCount: 0,
    };
  }
}

export function buildAiCsvPrompt(options: AiCsvPromptOptions): string {
  const count = Math.min(200, Math.max(1, Math.round(options.count || 20)));
  const dict = options.language === 'en' ? enQuizLocale : viQuizLocale;
  const topicText = options.topic.trim() || dict.importPromptTopicFallback;
  const diffMap: Record<PromptDifficulty, string> = {
    easy: dict.importPromptDiffEasy,
    hard: dict.importPromptDiffHard,
    medium: dict.importPromptDiffMedium,
    mixed: dict.importPromptDiffMixed,
  };
  return dict.importPromptTemplate
    .replaceAll('{sampleUrl}', options.sampleUrl)
    .replaceAll('{count}', String(count))
    .replaceAll('{topic}', topicText)
    .replaceAll('{difficulty}', diffMap[options.difficulty]);
}

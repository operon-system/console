import type { UpsertQuizQuestionInput } from '@operon/quiz-core';

import { OPERON_ECOSYSTEM_URLS } from '@operon/constants';
import {
  normalizeQuestionType,
  parseQuizJsonQuestions,
  validateQuizPack,
} from '@operon/quiz-core';

import { toHubPackInput, validateBackupPayload } from '../data/backup';
import enQuizLocale from '../locales/langs/en-US/quiz.json';
import viQuizLocale from '../locales/langs/vi-VN/quiz.json';

export const SAMPLE_JSON_PATH = '/templates/quiz-sample.json';
export const DEFAULT_PUBLIC_ORIGIN = OPERON_ECOSYSTEM_URLS.quiz;

export type PromptDifficulty = 'easy' | 'hard' | 'medium' | 'mixed';
export type PromptLanguage = 'en' | 'vi';

export interface ImportPreviewResult {
  count: number;
  error: null | string;
  kind?: 'array' | 'backup' | 'pack';
  multiCount: number;
  sample: UpsertQuizQuestionInput[];
  singleCount: number;
  surveyCount: number;
}

export interface AiJsonPromptOptions {
  count: number;
  difficulty: PromptDifficulty;
  language: PromptLanguage;
  sampleUrl: string;
  topic: string;
}

export function getSampleJsonUrl(origin?: string): string {
  const base =
    origin ??
    (globalThis.location?.origin && globalThis.location.origin !== 'null'
      ? globalThis.location.origin
      : DEFAULT_PUBLIC_ORIGIN);
  return new URL(SAMPLE_JSON_PATH, base).toString();
}

/** Strips outer markdown code fences (e.g. ```json ... ```) when users paste directly from AI chats. */
export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json|text|txt)?\s*\r?\n([\s\S]*?)\r?\n?```$/i.exec(
    trimmed,
  );
  return match?.[1] ? match[1].trim() : trimmed;
}

function summarizeQuestions(
  questions: UpsertQuizQuestionInput[],
  kind: 'array' | 'backup' | 'pack',
): ImportPreviewResult {
  let singleCount = 0;
  let multiCount = 0;
  let surveyCount = 0;
  for (const q of questions) {
    const t = normalizeQuestionType(q.questionType);
    if (t === 'multi') {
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
    kind,
    multiCount,
    sample: questions.slice(0, 3),
    singleCount,
    surveyCount,
  };
}

/** Validates JSON as a v1 backup, a quiz pack object, or a raw questions array (single SSOT). */
export function previewImportContent(raw: string): ImportPreviewResult {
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
    const parsed = JSON.parse(cleaned) as unknown;
    if (Array.isArray(parsed)) {
      return summarizeQuestions(parseQuizJsonQuestions(cleaned), 'array');
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      if (record.version === 1) {
        const backup = validateBackupPayload(parsed);
        return summarizeQuestions(backup.questions, 'backup');
      }
      const pack = toHubPackInput(parsed);
      if (pack) {
        const validated = validateQuizPack({
          category: pack.category,
          ...(pack.comparisons ? { comparisons: pack.comparisons } : {}),
          description: pack.description,
          difficulty: pack.difficulty,
          id: pack.id,
          language: pack.language,
          ...(pack.lessons ? { lessons: pack.lessons } : {}),
          ...(pack.logo ? { logo: pack.logo } : {}),
          questions: pack.questions,
          ...(pack.slug ? { slug: pack.slug } : {}),
          ...(pack.tags ? { tags: pack.tags } : {}),
          ...(pack.terms ? { terms: pack.terms } : {}),
          title: pack.title,
        });
        return summarizeQuestions(validated.questions, 'pack');
      }
    }
    throw new Error(
      'Unsupported JSON format. Expected a v1 backup, a quiz pack ({ id, title, questions }), or a questions array.',
    );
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

export function buildAiJsonPrompt(options: AiJsonPromptOptions): string {
  const dict = options.language === 'vi' ? viQuizLocale : enQuizLocale;
  const topic = options.topic.trim() || dict.importPromptTopicFallback;
  const difficultyMap: Record<PromptDifficulty, string> = {
    easy: dict.importPromptDiffEasy,
    hard: dict.importPromptDiffHard,
    medium: dict.importPromptDiffMedium,
    mixed: dict.importPromptDiffMixed,
  };
  return dict.importPromptTemplate
    .replace('{sampleUrl}', options.sampleUrl)
    .replace('{count}', String(options.count))
    .replace('{topic}', topic)
    .replace('{difficulty}', difficultyMap[options.difficulty]);
}

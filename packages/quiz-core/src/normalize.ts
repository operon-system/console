import type {
  NormalizedQuizQuestion,
  UpsertQuizQuestionInput,
} from './types.ts';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeDifficulty(raw?: string): string {
  const value = (raw ?? '').trim().toLowerCase();
  if (value === 'easy' || value === 'hard') return value;
  return 'medium';
}

export function normalizeMediaType(raw?: string): string {
  const value = (raw ?? '').trim().toLowerCase();
  if (value === 'code') return 'code';
  if (value === 'image' || value === 'image_data') return 'image_data';
  return 'none';
}

export function normalizeQuestionType(raw?: string): string {
  const value = (raw ?? '').trim().toLowerCase();
  if (
    value === 'multi' ||
    value === 'multiple' ||
    value === 'multiple answer'
  ) {
    return 'multi';
  }
  return value === 'survey' ? 'survey' : 'single';
}

/** Normalizes text for Vietnamese diacritic-insensitive search matching. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll(/[\u0110\u0111]/g, 'd')
    .trim()
    .toLowerCase();
}

export function slugify(value: string, maxLength = 60, fallback = ''): string {
  const slug = normalizeSearchText(value)
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replaceAll(/-+$/g, '');
  return slug || fallback;
}

export function sanitizeQuestion(
  input: UpsertQuizQuestionInput,
): NormalizedQuizQuestion {
  const questionType = normalizeQuestionType(input.questionType);
  const options = input.options
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 5);
  const indices = new Set<number>();
  for (const idx of input.correctIndices ?? []) {
    if (idx >= 0 && idx < options.length) indices.add(idx);
  }
  if (indices.size === 0 && options.length > 0) {
    if (questionType === 'survey') {
      for (let idx = 0; idx < options.length; idx += 1) indices.add(idx);
    } else {
      indices.add(0);
    }
  }
  const base = {
    correctIndices: [...indices].toSorted((a, b) => a - b),
    durationSeconds: clamp(input.durationSeconds ?? 45, 10, 600),
    explanation: (input.explanation ?? '').trim(),
    mediaContent: (input.mediaContent ?? '').trim(),
    mediaType: normalizeMediaType(input.mediaType),
    options,
    points: clamp(input.points ?? 1, 1, 20),
    question: input.question.trim(),
    questionType,
  };
  const analogy = (input.analogy ?? '').trim();
  const hint = (input.hint ?? '').trim();
  const level = (input.level ?? '').trim();
  const topic = (input.topic ?? '').trim();
  const extras: Partial<UpsertQuizQuestionInput> = {};
  if (analogy) extras.analogy = analogy;
  if (hint) extras.hint = hint;
  if (level) extras.level = level;
  if (topic) extras.topic = topic;
  if (
    input.optionExplanations &&
    Object.keys(input.optionExplanations).length > 0
  ) {
    extras.optionExplanations = input.optionExplanations;
  }
  if (input.trace && input.trace.length > 0) extras.trace = input.trace;
  return { ...base, ...extras } as NormalizedQuizQuestion;
}

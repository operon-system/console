import type {
  NormalizedQuizPack,
  PackValidationResult,
  QuizPackValidationOptions,
  QuizTraceNote,
  UpsertQuizQuestionInput,
} from './types.ts';

import { MAX_PACK_BYTES, utf8ByteLength } from './hub-contract.ts';
import {
  normalizePackComparisons,
  normalizePackLessons,
  normalizePackTerms,
  TOPIC_RE,
} from './learning-validator.ts';
import { isSafeImageDataUrl, normalizePackLogo } from './logo.ts';
import { normalizeQuestionType, sanitizeQuestion } from './normalize.ts';

export const PACK_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
/**
 * Pack id accepts either:
 * - an alias slug (curated, doubles as SEO slug), or
 * - an opaque UUID v1-v5, or
 * - an opaque 21-char nanoid (URL-safe alphabet).
 */
export const PACK_ID_RE =
  /^(?:[a-z0-9][a-z0-9-]{1,63}|[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|[A-Za-z0-9_-]{21})$/;
export const TAG_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const LANGUAGE_RE = /^[a-z]{2}(?:-[A-Za-z0-9]{2,8})?$/;
export const MAX_PACK_TAGS = 10;
export const MAX_PACK_QUESTIONS = 500;
export const MAX_MEDIA_CONTENT_CHARS = 64 * 1024;

const VALID_DIFFICULTIES = new Set(['easy', 'hard', 'medium']);
const VALID_PACK_KEYS = new Set([
  '$schema',
  'category',
  'comparisons',
  'description',
  'difficulty',
  'id',
  'language',
  'lessons',
  'logo',
  'published',
  'questions',
  'slug',
  'tags',
  'terms',
  'title',
]);
const VALID_QUESTION_KEYS = new Set([
  'analogy',
  'correctIndices',
  'durationSeconds',
  'explanation',
  'hint',
  'level',
  'mediaContent',
  'mediaType',
  'optionExplanations',
  'options',
  'points',
  'question',
  'questionType',
  'topic',
  'trace',
]);
const VALID_LEVELS = new Set(['apply', 'recognize', 'understand']);
const VALID_TYPES = new Set([
  'multi',
  'multiple',
  'multiple answer',
  'single',
  'single answer',
  'survey',
]);

function normalizePackTags(raw: unknown): string[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new TypeError('tags must be an array of lowercase tag slugs.');
  }
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      throw new TypeError('tags must contain only strings.');
    }
    const slug = item.trim().toLowerCase();
    if (!TAG_SLUG_RE.test(slug)) {
      throw new Error(
        `Invalid tag '${item}'. Tags must match ^[a-z0-9][a-z0-9-]{0,31}$.`,
      );
    }
    if (seen.has(slug)) {
      throw new Error(`Duplicate tag '${slug}' is not allowed.`);
    }
    seen.add(slug);
    tags.push(slug);
  }
  if (tags.length > MAX_PACK_TAGS) {
    throw new Error(`tags must contain at most ${MAX_PACK_TAGS} items.`);
  }
  return tags;
}

/** Strict validation for hub packs: rejects bad questions instead of silently fixing them. */
export function validatePackQuestions(raw: unknown): PackValidationResult {
  const errors: string[] = [];
  const questions: UpsertQuizQuestionInput[] = [];
  if (!Array.isArray(raw)) {
    return { errors: ['questions must be an array'], questions };
  }
  if (raw.length === 0) {
    return { errors: ['questions must not be empty'], questions };
  }
  if (raw.length > MAX_PACK_QUESTIONS) {
    return {
      errors: [`questions must contain at most ${MAX_PACK_QUESTIONS} items`],
      questions,
    };
  }
  const seen = new Set<string>();

  raw.forEach((item, idx) => {
    const n = idx + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`question ${n}: must be an object`);
      return;
    }
    const q = item as Record<string, unknown>;
    for (const key of Object.keys(q)) {
      if (!VALID_QUESTION_KEYS.has(key)) {
        errors.push(`question ${n}: unknown field '${key}'`);
        return;
      }
    }
    if (typeof q.question !== 'string' || q.question.trim().length === 0) {
      errors.push(`question ${n}: text is required`);
      return;
    }
    const questionText = q.question.trim();
    const dedupeKey = questionText.toLowerCase();
    if (seen.has(dedupeKey)) {
      errors.push(`question ${n}: duplicate question text`);
      return;
    }
    seen.add(dedupeKey);

    if (!Array.isArray(q.options)) {
      errors.push(`question ${n}: options must be an array`);
      return;
    }
    const options = q.options
      .filter((opt): opt is string => typeof opt === 'string')
      .map((opt) => opt.trim())
      .filter((opt) => opt.length > 0);
    if (options.length !== q.options.length) {
      errors.push(`question ${n}: options must be non-empty strings`);
      return;
    }
    if (options.length < 2 || options.length > 5) {
      errors.push(`question ${n}: needs 2 to 5 options`);
      return;
    }
    const optionKeys = new Set(options.map((opt) => opt.toLowerCase()));
    if (optionKeys.size !== options.length) {
      errors.push(`question ${n}: duplicate options are not allowed`);
      return;
    }

    const rawType =
      typeof q.questionType === 'string' ? q.questionType : 'single';
    const typeKey = rawType.trim().toLowerCase();
    if (!VALID_TYPES.has(typeKey)) {
      errors.push(`question ${n}: unsupported questionType '${rawType}'`);
      return;
    }
    const questionType = normalizeQuestionType(rawType);

    const rawIndices = Array.isArray(q.correctIndices) ? q.correctIndices : [];
    if (q.correctIndices !== undefined && !Array.isArray(q.correctIndices)) {
      errors.push(`question ${n}: correctIndices must be an array`);
      return;
    }
    const validIndices = rawIndices.filter(
      (v): v is number =>
        typeof v === 'number' &&
        Number.isInteger(v) &&
        v >= 0 &&
        v < options.length,
    );
    if (validIndices.length !== rawIndices.length) {
      errors.push(
        `question ${n}: correctIndices must be integers between 0 and ${options.length - 1}`,
      );
      return;
    }
    if (new Set(validIndices).size !== validIndices.length) {
      errors.push(`question ${n}: duplicate correctIndices are not allowed`);
      return;
    }
    if (questionType === 'single' && validIndices.length !== 1) {
      errors.push(
        validIndices.length === 0
          ? `question ${n}: at least one correct answer is required`
          : `question ${n}: single choice must have exactly 1 correct answer`,
      );
      return;
    }
    if (questionType === 'multi' && validIndices.length === 0) {
      errors.push(`question ${n}: at least one correct answer is required`);
      return;
    }

    if (
      q.points !== undefined &&
      (typeof q.points !== 'number' ||
        !Number.isInteger(q.points) ||
        q.points < 1 ||
        q.points > 20)
    ) {
      errors.push(`question ${n}: points must be an integer from 1 to 20`);
      return;
    }
    if (
      q.durationSeconds !== undefined &&
      (typeof q.durationSeconds !== 'number' ||
        !Number.isInteger(q.durationSeconds) ||
        q.durationSeconds < 10 ||
        q.durationSeconds > 600)
    ) {
      errors.push(
        `question ${n}: durationSeconds must be an integer from 10 to 600`,
      );
      return;
    }
    const rawMediaType =
      typeof q.mediaType === 'string'
        ? q.mediaType.trim().toLowerCase()
        : 'none';
    if (!['code', 'image_data', 'none'].includes(rawMediaType)) {
      errors.push(`question ${n}: mediaType must be none, code or image_data`);
      return;
    }
    const mediaContent =
      typeof q.mediaContent === 'string' ? q.mediaContent.trim() : '';
    if (mediaContent.length > MAX_MEDIA_CONTENT_CHARS) {
      errors.push(
        `question ${n}: mediaContent exceeds ${MAX_MEDIA_CONTENT_CHARS} characters`,
      );
      return;
    }
    if (rawMediaType === 'image_data' && !isSafeImageDataUrl(mediaContent)) {
      errors.push(
        /^data:image\//i.test(mediaContent)
          ? `question ${n}: image_data mediaContent must be a safe data:image/ URI`
          : `question ${n}: image_data mediaContent must be a data:image/ URI`,
      );
      return;
    }
    if (rawMediaType === 'code' && mediaContent.length === 0) {
      errors.push(`question ${n}: code mediaContent must not be empty`);
      return;
    }
    if (rawMediaType === 'none' && mediaContent.length > 0) {
      errors.push(
        `question ${n}: mediaContent must be empty when mediaType is none`,
      );
      return;
    }

    const analogy = typeof q.analogy === 'string' ? q.analogy.trim() : '';
    if (
      q.analogy !== undefined &&
      (typeof q.analogy !== 'string' || analogy.length > 400)
    ) {
      errors.push(`question ${n}: analogy must be a string up to 400 chars`);
      return;
    }
    const hint = typeof q.hint === 'string' ? q.hint.trim() : '';
    if (
      q.hint !== undefined &&
      (typeof q.hint !== 'string' || hint.length > 300)
    ) {
      errors.push(`question ${n}: hint must be a string up to 300 chars`);
      return;
    }
    let topic: string | undefined;
    if (q.topic !== undefined) {
      if (typeof q.topic !== 'string' || !TOPIC_RE.test(q.topic.trim())) {
        errors.push(`question ${n}: topic must be a lowercase slug`);
        return;
      }
      topic = q.topic.trim();
    }
    let level: string | undefined;
    if (q.level !== undefined) {
      if (typeof q.level !== 'string' || !VALID_LEVELS.has(q.level.trim())) {
        errors.push(
          `question ${n}: level must be recognize, understand or apply`,
        );
        return;
      }
      level = q.level.trim();
    }
    let optionExplanations: Record<string, string> | undefined;
    if (q.optionExplanations !== undefined) {
      if (
        !q.optionExplanations ||
        typeof q.optionExplanations !== 'object' ||
        Array.isArray(q.optionExplanations)
      ) {
        errors.push(`question ${n}: optionExplanations must be an object`);
        return;
      }
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(
        q.optionExplanations as Record<string, unknown>,
      )) {
        const optionIdx = Number(k);
        if (
          !Number.isInteger(optionIdx) ||
          optionIdx < 0 ||
          optionIdx >= options.length
        ) {
          errors.push(
            `question ${n}: optionExplanations key '${k}' must be a valid option index`,
          );
          return;
        }
        if (typeof v !== 'string' || !v.trim() || v.trim().length > 300) {
          errors.push(
            `question ${n}: optionExplanations values must be strings up to 300 chars`,
          );
          return;
        }
        out[String(optionIdx)] = v.trim();
      }
      if (Object.keys(out).length > 0) optionExplanations = out;
    }
    let trace: QuizTraceNote[] | undefined;
    if (q.trace !== undefined) {
      if (
        !Array.isArray(q.trace) ||
        q.trace.length === 0 ||
        q.trace.length > 20
      ) {
        errors.push(`question ${n}: trace must be an array of 1-20 items`);
        return;
      }
      const out: QuizTraceNote[] = [];
      for (const traceItem of q.trace) {
        if (
          !traceItem ||
          typeof traceItem !== 'object' ||
          Array.isArray(traceItem)
        ) {
          errors.push(`question ${n}: trace items must be objects`);
          return;
        }
        const t = traceItem as Record<string, unknown>;
        if (
          typeof t.line !== 'number' ||
          !Number.isInteger(t.line) ||
          t.line < 1 ||
          t.line > 500 ||
          typeof t.note !== 'string' ||
          !t.note.trim() ||
          t.note.trim().length > 200
        ) {
          errors.push(
            `question ${n}: trace items need line (>=1) and note (<=200 chars)`,
          );
          return;
        }
        out.push({ line: t.line, note: t.note.trim() });
      }
      trace = out;
    }
    questions.push(
      sanitizeQuestion({
        analogy,
        correctIndices: validIndices,
        durationSeconds:
          typeof q.durationSeconds === 'number' ? q.durationSeconds : undefined,
        explanation: typeof q.explanation === 'string' ? q.explanation : '',
        hint,
        level,
        mediaContent,
        mediaType: rawMediaType,
        optionExplanations,
        options,
        points: typeof q.points === 'number' ? q.points : undefined,
        question: questionText,
        questionType,
        topic,
        trace,
      }),
    );
  });

  return { errors, questions };
}

/** Validates and normalizes a complete quiz pack file or MCP payload. */
export function validateQuizPack(
  raw: unknown,
  options: QuizPackValidationOptions = {},
): NormalizedQuizPack {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Pack must be a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!VALID_PACK_KEYS.has(key)) {
      throw new Error(`Unknown pack field '${key}'.`);
    }
  }
  if (typeof obj.id !== 'string' || !PACK_ID_RE.test(obj.id)) {
    throw new Error(
      'id must be an alias slug (a-z, 0-9, dash; 2-64 chars), a lowercase UUID v4, or a 21-char nanoid.',
    );
  }
  if (
    obj.slug !== undefined &&
    (typeof obj.slug !== 'string' || !PACK_SLUG_RE.test(obj.slug.trim()))
  ) {
    throw new Error(
      'slug must be a lowercase SEO alias slug (a-z, 0-9, dash), 2-64 chars.',
    );
  }
  const slug =
    typeof obj.slug === 'string' && obj.slug.trim()
      ? obj.slug.trim()
      : undefined;
  if (options.expectedId) {
    const matchesFile =
      obj.id === options.expectedId ||
      (slug !== undefined && slug === options.expectedId);
    if (!matchesFile) {
      throw new Error(
        `Pack id '${obj.id}'${slug ? ` (slug '${slug}')` : ''} must match file name '${options.expectedId}.json'.`,
      );
    }
  }
  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    throw new Error('title is required.');
  }
  if (obj.description !== undefined && typeof obj.description !== 'string') {
    throw new TypeError('description must be a string.');
  }
  if (obj.category !== undefined && typeof obj.category !== 'string') {
    throw new TypeError('category must be a string.');
  }
  if (
    obj.difficulty !== undefined &&
    (typeof obj.difficulty !== 'string' ||
      !VALID_DIFFICULTIES.has(obj.difficulty.trim().toLowerCase()))
  ) {
    throw new Error("difficulty must be 'easy', 'medium', or 'hard'.");
  }
  if (
    obj.language !== undefined &&
    (typeof obj.language !== 'string' || !LANGUAGE_RE.test(obj.language.trim()))
  ) {
    throw new Error(
      "language must be a valid language tag, e.g. 'en' or 'vi'.",
    );
  }
  if (obj.published !== undefined && typeof obj.published !== 'boolean') {
    throw new TypeError('published must be a boolean.');
  }
  const tags = normalizePackTags(obj.tags);
  const logo = normalizePackLogo(obj.logo);

  const { errors, questions } = validatePackQuestions(obj.questions);
  if (errors.length > 0) {
    throw new Error(`Pack validation failed:\n- ${errors.join('\n- ')}`);
  }

  const normalizedQuestions = questions.map((q) => sanitizeQuestion(q));
  const lessons = normalizePackLessons(obj.lessons);
  const terms = normalizePackTerms(obj.terms);
  const comparisons = normalizePackComparisons(obj.comparisons);

  const pack: NormalizedQuizPack = {
    category:
      typeof obj.category === 'string' && obj.category.trim()
        ? obj.category.trim()
        : 'general',
    ...(comparisons.length > 0 ? { comparisons } : {}),
    description:
      typeof obj.description === 'string' ? obj.description.trim() : '',
    difficulty:
      typeof obj.difficulty === 'string'
        ? (obj.difficulty.trim().toLowerCase() as 'easy' | 'hard' | 'medium')
        : 'medium',
    id: obj.id,
    language:
      typeof obj.language === 'string' && obj.language.trim()
        ? obj.language.trim()
        : 'en',
    ...(lessons.length > 0 ? { lessons } : {}),
    logo,
    published: obj.published === undefined ? null : obj.published,
    question_count: normalizedQuestions.length,
    questions: normalizedQuestions,
    ...(slug ? { slug } : {}),
    tags,
    ...(terms.length > 0 ? { terms } : {}),
    title: obj.title.trim(),
  };

  const maxBytes = options.maxBytes ?? MAX_PACK_BYTES;
  const serializedBytes = utf8ByteLength(JSON.stringify(pack));
  if (serializedBytes > maxBytes) {
    throw new Error(
      `Pack payload (${serializedBytes} bytes) exceeds ${maxBytes} bytes limit.`,
    );
  }
  return pack;
}

const RAW_MARKDOWN_BOLD_RE = /\*\*[^*]+\*\*/;
const RAW_HTML_TAG_RE = /<(?:br|b|i|code|p|div|span)\b/i;

/** Non-blocking content quality audit for normalized quiz packs (CLI/MCP/tests). */
export function auditPackQuality(
  pack: Pick<NormalizedQuizPack, 'logo' | 'questions'>,
): string[] {
  const warnings: string[] = [];
  if (!pack.logo) {
    warnings.push('pack: missing logo');
  }

  const singleDist = new Map<number, number>();
  let singleCount = 0;
  let longestCorrectCount = 0;

  pack.questions.forEach((q, idx) => {
    const n = idx + 1;
    const textFields: Array<[string, string]> = [
      ['question', q.question],
      ['explanation', q.explanation],
      ['hint', q.hint ?? ''],
      ['analogy', q.analogy ?? ''],
    ];
    q.options.forEach((opt, oi) => textFields.push([`options[${oi}]`, opt]));
    for (const [field, value] of textFields) {
      if (RAW_MARKDOWN_BOLD_RE.test(value)) {
        warnings.push(`question ${n}: raw markdown bold in ${field}`);
      }
      if (RAW_HTML_TAG_RE.test(value)) {
        warnings.push(`question ${n}: raw HTML tag in ${field}`);
      }
    }
    if (q.explanation.trim().length > 0 && q.explanation.trim().length < 15) {
      warnings.push(`question ${n}: explanation shorter than 15 chars`);
    }
    if (
      q.questionType === 'single' &&
      q.correctIndices.length === 1 &&
      q.options.length >= 3
    ) {
      const ci = q.correctIndices[0];
      if (ci !== undefined) {
        singleCount += 1;
        singleDist.set(ci, (singleDist.get(ci) ?? 0) + 1);
        const lengths = q.options.map((opt) => opt.length);
        const maxLen = Math.max(...lengths);
        if (
          lengths[ci] === maxLen &&
          lengths.filter((len) => len === maxLen).length === 1
        ) {
          longestCorrectCount += 1;
        }
      }
    }
  });

  if (singleCount >= 10) {
    for (const [idx, count] of singleDist.entries()) {
      if (count / singleCount > 0.5) {
        warnings.push(
          `pack: answer index ${idx} skew (${count}/${singleCount} single-choice questions)`,
        );
      }
    }
    if (longestCorrectCount / singleCount > 0.5) {
      warnings.push(
        `pack: longest-option giveaway (${longestCorrectCount}/${singleCount} single-choice questions)`,
      );
    }
  }

  return warnings;
}

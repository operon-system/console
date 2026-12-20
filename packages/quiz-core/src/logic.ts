import type {
  QuizComparison,
  QuizComparisonRow,
  QuizLesson,
  QuizQuestionRecord,
  QuizTermCard,
  QuizTraceNote,
  UpsertQuizQuestionInput,
} from './types';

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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type NormalizedQuizQuestion = Pick<
  UpsertQuizQuestionInput,
  'analogy' | 'hint' | 'level' | 'optionExplanations' | 'topic' | 'trace'
> &
  Required<
    Omit<
      UpsertQuizQuestionInput,
      'analogy' | 'hint' | 'level' | 'optionExplanations' | 'topic' | 'trace'
    >
  >;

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

/** Parses RFC-4180 CSV text (quoted cells, `""` escapes, CRLF) into rows of trimmed cells. */
export function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const text = raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
  let i = 0;

  const endRow = () => {
    row.push(cell.trim());
    cell = '';
    if (row.some((s) => s.length > 0)) rows.push(row);
    row = [];
  };

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      endRow();
    } else {
      cell += ch;
    }
    i += 1;
  }

  if (cell.length > 0 || row.length > 0) endRow();
  return rows;
}

function cellAt(
  row: string[],
  headers: Map<string, number>,
  keys: string[],
): string {
  for (const key of keys) {
    const idx = headers.get(key);
    if (idx !== undefined) return row[idx] ?? '';
  }
  return '';
}

/** Parses jovVix 12-column CSV or the standard quiz CSV headers. */
export function parseQuizCsvQuestions(
  csvText: string,
): UpsertQuizQuestionInput[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error(
      'CSV must include a header row and at least one question row.',
    );
  }
  const headers = new Map<string, number>();
  (rows[0] ?? []).forEach((h, i) => headers.set(h.trim().toLowerCase(), i));

  const parsed: UpsertQuizQuestionInput[] = [];
  rows.slice(1).forEach((row, rowIdx) => {
    const question = cellAt(row, headers, [
      'question text',
      'question',
      'prompt',
    ]);
    if (!question.trim()) return;
    const qType = cellAt(row, headers, ['question type', 'type']);
    const points = Number.parseInt(
      cellAt(row, headers, ['points', 'score']),
      10,
    );

    const options: string[] = [];
    for (let n = 1; n <= 5; n += 1) {
      const val = cellAt(row, headers, [`option ${n}`, `option_${n}`]);
      if (val.trim()) options.push(val);
    }
    if (options.length < 2) {
      throw new Error(`Row ${rowIdx + 2} has fewer than 2 non-empty options.`);
    }

    const ansRaw = cellAt(row, headers, [
      'correct answer',
      'answer',
      'correct_answers',
    ]);
    const correctIndices = ansRaw
      .split(/[|,;]/)
      .map((part) => Number.parseInt(part.trim(), 10))
      .filter((oneBased) => Number.isInteger(oneBased) && oneBased >= 1)
      .map((oneBased) => oneBased - 1)
      .filter((zeroBased) => zeroBased < options.length);

    const qMedia = cellAt(row, headers, [
      'question media',
      'question_media',
      'media',
    ]);
    const resource = cellAt(row, headers, [
      'resource',
      'explanation',
      'rationale',
    ]);

    let mediaType = 'none';
    if (qMedia.startsWith('data:image/')) {
      mediaType = 'image_data';
    } else if (qMedia) {
      mediaType = 'code';
    }

    parsed.push(
      sanitizeQuestion({
        correctIndices,
        durationSeconds: 45,
        explanation: resource,
        mediaContent: qMedia,
        mediaType,
        options,
        points: Number.isNaN(points) ? 1 : points,
        question,
        questionType: qType,
      }),
    );
  });

  if (parsed.length === 0) {
    throw new Error('No valid question rows found in CSV.');
  }
  return parsed;
}

/** Parses a JSON array of question objects. */
export function parseQuizJsonQuestions(
  jsonText: string,
): UpsertQuizQuestionInput[] {
  let data: unknown;
  try {
    data = JSON.parse(jsonText);
  } catch (error) {
    throw new Error(
      `Invalid quiz JSON array: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (!Array.isArray(data)) {
    throw new TypeError(
      'Invalid quiz JSON array: expected an array of questions.',
    );
  }
  return data.map((item) => {
    const raw = (item ?? {}) as Partial<UpsertQuizQuestionInput>;
    if (typeof raw.question !== 'string' || !Array.isArray(raw.options)) {
      throw new TypeError(
        'Invalid quiz JSON array: each question needs "question" text and "options".',
      );
    }
    return raw as UpsertQuizQuestionInput;
  });
}

export function isAnswerCorrect(
  question: Pick<QuizQuestionRecord, 'correctIndices' | 'questionType'>,
  selected: number[],
): boolean {
  if (question.questionType === 'survey') return selected.length > 0;
  const expected = [...question.correctIndices].toSorted((a, b) => a - b);
  const picked = [...selected].toSorted((a, b) => a - b);
  return (
    expected.length === picked.length &&
    expected.every((val, idx) => val === picked[idx])
  );
}

export interface PackValidationResult {
  errors: string[];
  questions: UpsertQuizQuestionInput[];
}

export interface NormalizedQuizPack {
  category: string;
  description: string;
  difficulty: 'easy' | 'hard' | 'medium';
  id: string;
  language: string;
  logo: string;
  published: boolean | null;
  comparisons?: QuizComparison[];
  lessons?: QuizLesson[];
  question_count: number;
  questions: NormalizedQuizQuestion[];
  slug?: string;
  tags: string[];
  terms?: QuizTermCard[];
  title: string;
}

export interface QuizPackValidationOptions {
  expectedId?: string;
  maxBytes?: number;
}

export const PACK_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
/**
 * Pack id accepts either:
 * - an alias slug (curated, doubles as SEO slug), or
 * - an opaque UUID v4, or
 * - an opaque 21-char nanoid (URL-safe alphabet).
 */
export const PACK_ID_RE =
  /^(?:[a-z0-9][a-z0-9-]{1,63}|[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|[A-Za-z0-9_-]{21})$/;
export const TAG_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const MAX_PACK_BYTES = 400_000;
export const MAX_LOGO_CHARS = 16_384;
const LOCAL_LOGO_RE = /^\/logos\/[a-z0-9-]+\.svg$/;
const DATA_IMAGE_LOGO_RE = /^data:image\/(svg\+xml|png|webp)[;,]/i;
const UNSAFE_SVG_RE =
  /<script\b|<foreignobject\b|javascript:|vbscript:|\bon[a-z]+\s*=/i;
const MAX_PACK_TAGS = 10;
const LANGUAGE_RE = /^[a-z]{2}(?:-[A-Za-z0-9]{2,8})?$/;
const MAX_PACK_QUESTIONS = 500;
const MAX_MEDIA_CONTENT_CHARS = 64 * 1024;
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
const TOPIC_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const VALID_LEVELS = new Set(['apply', 'recognize', 'understand']);
const VALID_TYPES = new Set([
  'multi',
  'multiple',
  'multiple answer',
  'single',
  'single answer',
  'survey',
]);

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
    if (rawMediaType === 'image_data' && !/^data:image\//i.test(mediaContent)) {
      errors.push(
        `question ${n}: image_data mediaContent must be a data:image/ URI`,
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
        const idx = Number(k);
        if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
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
        out[String(idx)] = v.trim();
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
      for (const item of q.trace) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          errors.push(`question ${n}: trace items must be objects`);
          return;
        }
        const t = item as Record<string, unknown>;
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

function normalizePackLogo(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') {
    throw new TypeError('logo must be a string.');
  }
  const logo = raw.trim();
  if (!logo) return '';
  if (logo.length > MAX_LOGO_CHARS) {
    throw new Error(`logo exceeds ${MAX_LOGO_CHARS} characters.`);
  }
  if (LOCAL_LOGO_RE.test(logo)) return logo;
  if (!DATA_IMAGE_LOGO_RE.test(logo)) {
    throw new Error(
      'logo must be a /logos/<slug>.svg path or a data:image/(svg+xml|png|webp) URI.',
    );
  }
  if (/^data:image\/svg\+xml/i.test(logo)) {
    const commaIdx = logo.indexOf(',');
    const meta = commaIdx === -1 ? '' : logo.slice(0, commaIdx);
    const body = commaIdx === -1 ? '' : logo.slice(commaIdx + 1);
    let decoded: string;
    try {
      decoded = /;base64$/i.test(meta) ? atob(body) : decodeURIComponent(body);
    } catch {
      throw new Error('logo SVG data URI could not be decoded.');
    }
    if (UNSAFE_SVG_RE.test(decoded)) {
      throw new Error('logo SVG contains disallowed active content.');
    }
  }
  return logo;
}

/** Validates and normalizes a complete quiz pack file or MCP payload. */
const TEXT = (
  raw: unknown,
  field: string,
  max: number,
  required = false,
): string => {
  if (raw === undefined && !required) return '';
  if (typeof raw !== 'string') throw new Error(`${field} must be a string.`);
  const v = raw.trim();
  if (required && !v) throw new Error(`${field} is required.`);
  if (v.length > max) throw new Error(`${field} must be at most ${max} chars.`);
  return v;
};
const SLUG = (raw: unknown, field: string): string => {
  if (typeof raw !== 'string' || !TOPIC_RE.test(raw.trim())) {
    throw new Error(`${field} must be a lowercase slug.`);
  }
  return raw.trim();
};

function normalizePackLessons(raw: unknown): QuizLesson[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 50) {
    throw new Error('lessons must be an array of at most 50 items.');
  }
  const out: QuizLesson[] = [];
  const ids = new Set<string>();
  for (const [i, item] of raw.entries()) {
    const n = i + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`lesson ${n}: must be an object.`);
    }
    const o = item as Record<string, unknown>;
    for (const key of Object.keys(o)) {
      if (
        ![
          'analogy',
          'code',
          'id',
          'summary',
          'terms',
          'title',
          'topic',
        ].includes(key)
      ) {
        throw new Error(`lesson ${n}: unknown field '${key}'.`);
      }
    }
    const id = SLUG(o.id, `lesson ${n}: id`);
    if (ids.has(id)) throw new Error(`lesson ${n}: duplicate id '${id}'.`);
    ids.add(id);
    let terms: string[] = [];
    if (o.terms !== undefined) {
      if (!Array.isArray(o.terms) || o.terms.length > 20) {
        throw new Error(
          `lesson ${n}: terms must be an array of at most 20 strings.`,
        );
      }
      terms = o.terms.map((t, ti) =>
        TEXT(t, `lesson ${n}: terms[${ti}]`, 60, true),
      );
    }
    out.push({
      analogy: TEXT(o.analogy, `lesson ${n}: analogy`, 600),
      code: TEXT(o.code, `lesson ${n}: code`, 2000),
      id,
      summary: TEXT(o.summary, `lesson ${n}: summary`, 1600, true),
      terms,
      title: TEXT(o.title, `lesson ${n}: title`, 120, true),
      topic: SLUG(o.topic, `lesson ${n}: topic`),
    });
  }
  return out;
}

function normalizePackTerms(raw: unknown): QuizTermCard[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 100) {
    throw new Error('terms must be an array of at most 100 items.');
  }
  const out: QuizTermCard[] = [];
  for (const [i, item] of raw.entries()) {
    const n = i + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`term ${n}: must be an object.`);
    }
    const o = item as Record<string, unknown>;
    for (const key of Object.keys(o)) {
      if (
        ![
          'analogy',
          'confuseWith',
          'definition',
          'example',
          'term',
          'topic',
        ].includes(key)
      ) {
        throw new Error(`term ${n}: unknown field '${key}'.`);
      }
    }
    const card: QuizTermCard = {
      definition: TEXT(o.definition, `term ${n}: definition`, 400, true),
      term: TEXT(o.term, `term ${n}: term`, 80, true),
    };
    const analogy = TEXT(o.analogy, `term ${n}: analogy`, 400);
    if (analogy) card.analogy = analogy;
    const confuseWith = TEXT(o.confuseWith, `term ${n}: confuseWith`, 300);
    if (confuseWith) card.confuseWith = confuseWith;
    const example = TEXT(o.example, `term ${n}: example`, 400);
    if (example) card.example = example;
    if (o.topic !== undefined) card.topic = SLUG(o.topic, `term ${n}: topic`);
    out.push(card);
  }
  return out;
}

function normalizePackComparisons(raw: unknown): QuizComparison[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 30) {
    throw new Error('comparisons must be an array of at most 30 items.');
  }
  const out: QuizComparison[] = [];
  for (const [i, item] of raw.entries()) {
    const n = i + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`comparison ${n}: must be an object.`);
    }
    const o = item as Record<string, unknown>;
    for (const key of Object.keys(o)) {
      if (!['analogy', 'columns', 'id', 'rows', 'title'].includes(key)) {
        throw new Error(`comparison ${n}: unknown field '${key}'.`);
      }
    }
    if (
      !Array.isArray(o.columns) ||
      o.columns.length !== 2 ||
      typeof o.columns[0] !== 'string' ||
      typeof o.columns[1] !== 'string' ||
      !o.columns[0].trim() ||
      !o.columns[1].trim()
    ) {
      throw new Error(
        `comparison ${n}: columns must be exactly 2 non-empty strings.`,
      );
    }
    if (!Array.isArray(o.rows) || o.rows.length === 0 || o.rows.length > 20) {
      throw new Error(`comparison ${n}: rows must be an array of 1-20 items.`);
    }
    const rows: QuizComparisonRow[] = [];
    for (const [ri, row] of o.rows.entries()) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error(`comparison ${n}: row ${ri + 1} must be an object.`);
      }
      const r = row as Record<string, unknown>;
      rows.push({
        a: TEXT(r.a, `comparison ${n}: row ${ri + 1} a`, 300, true),
        aspect: TEXT(
          r.aspect,
          `comparison ${n}: row ${ri + 1} aspect`,
          120,
          true,
        ),
        b: TEXT(r.b, `comparison ${n}: row ${ri + 1} b`, 300, true),
      });
    }
    const c: QuizComparison = {
      columns: [o.columns[0].trim(), o.columns[1].trim()],
      rows,
      title: TEXT(o.title, `comparison ${n}: title`, 120, true),
    };
    const analogy = TEXT(o.analogy, `comparison ${n}: analogy`, 500);
    if (analogy) c.analogy = analogy;
    if (o.id !== undefined) c.id = SLUG(o.id, `comparison ${n}: id`);
    out.push(c);
  }
  return out;
}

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
  const maxBytes = options.maxBytes ?? MAX_PACK_BYTES;
  const serializedBytes = new TextEncoder().encode(
    JSON.stringify(normalizedQuestions),
  ).length;
  if (serializedBytes > maxBytes) {
    throw new Error(
      `Pack questions payload (${serializedBytes} bytes) exceeds ${maxBytes} bytes limit.`,
    );
  }

  const lessons = normalizePackLessons(obj.lessons);
  const terms = normalizePackTerms(obj.terms);
  const comparisons = normalizePackComparisons(obj.comparisons);
  return {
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
}

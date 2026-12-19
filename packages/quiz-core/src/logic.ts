import type { QuizQuestionRecord, UpsertQuizQuestionInput } from './types';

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

export function sanitizeQuestion(
  input: UpsertQuizQuestionInput,
): Required<UpsertQuizQuestionInput> {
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
  return {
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

const MAX_PACK_QUESTIONS = 500;
const MAX_MEDIA_CONTENT_CHARS = 64 * 1024;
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
    const q = (item ?? {}) as Record<string, unknown>;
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

    const rawType =
      typeof q.questionType === 'string' ? q.questionType : 'single';
    const typeKey = rawType.trim().toLowerCase();
    if (!VALID_TYPES.has(typeKey)) {
      errors.push(`question ${n}: unsupported questionType '${rawType}'`);
      return;
    }
    const questionType = normalizeQuestionType(rawType);

    const rawIndices = Array.isArray(q.correctIndices) ? q.correctIndices : [];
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
    if (questionType !== 'survey' && validIndices.length === 0) {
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
    const mediaType = typeof q.mediaType === 'string' ? q.mediaType : 'none';
    if (!['code', 'image_data', 'none'].includes(mediaType.toLowerCase())) {
      errors.push(`question ${n}: mediaType must be none, code or image_data`);
      return;
    }
    const mediaContent =
      typeof q.mediaContent === 'string' ? q.mediaContent : '';
    if (mediaContent.length > MAX_MEDIA_CONTENT_CHARS) {
      errors.push(
        `question ${n}: mediaContent exceeds ${MAX_MEDIA_CONTENT_CHARS} characters`,
      );
      return;
    }

    questions.push(
      sanitizeQuestion({
        correctIndices: validIndices,
        durationSeconds:
          typeof q.durationSeconds === 'number' ? q.durationSeconds : undefined,
        explanation: typeof q.explanation === 'string' ? q.explanation : '',
        mediaContent,
        mediaType,
        options,
        points: typeof q.points === 'number' ? q.points : undefined,
        question: questionText,
        questionType,
      }),
    );
  });

  return { errors, questions };
}

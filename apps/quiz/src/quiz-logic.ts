import type { UpsertQuizQuestionInput } from './types';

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

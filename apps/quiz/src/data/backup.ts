import type { QuizAttemptRecord, QuizQuestionRecord } from '@operon/quiz-core';

import type { PackRow, QuizDatabase, QuizResponseRow, QuizRow } from '../db';
import type { HubPackInput } from './pack-installer';

import {
  isSafeImageDataUrl,
  isSafeLogo,
  utf8ByteLength,
} from '@operon/quiz-core';

import { classifyStorageError, notifyQuizChanged, quizDb } from '../db';
import { hasUnsafePrototypeKey, isPlainObject } from '../utils/storage';
import { BOOKMARKS_META_KEY, loadBookmarkedQuestionIds } from './bookmarks';

export const MAX_BACKUP_BYTES = 10_000_000;
const BACKUP_FETCH_TIMEOUT_MS = 15_000;
const MAX_BACKUP_QUIZZES = 1000;
const MAX_BACKUP_QUESTIONS = 25_000;
const MAX_BACKUP_ATTEMPTS = 25_000;
const MAX_BACKUP_RESPONSES = 100_000;
const MAX_BACKUP_PACKS = 1000;

export interface QuizBackupPayload {
  attempts: QuizAttemptRecord[];
  bookmarks?: string[];
  exportedAt: string;
  packs: PackRow[];
  questions: QuizQuestionRecord[];
  quizzes: QuizRow[];
  responses: QuizResponseRow[];
  version: 1;
}

function assertString(value: unknown, label: string, required = false): string {
  if (typeof value !== 'string') {
    throw new TypeError(`Invalid backup: ${label} must be a string.`);
  }
  if (required && value.trim().length === 0) {
    throw new Error(`Invalid backup: ${label} must not be empty.`);
  }
  return value;
}

function assertFiniteNumber(
  value: unknown,
  label: string,
  options: { integer?: boolean; max?: number; min?: number } = {},
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`Invalid backup: ${label} must be a finite number.`);
  }
  if (options.integer && !Number.isInteger(value)) {
    throw new TypeError(`Invalid backup: ${label} must be an integer.`);
  }
  if (options.min !== undefined && value < options.min) {
    throw new Error(`Invalid backup: ${label} must be >= ${options.min}.`);
  }
  if (options.max !== undefined && value > options.max) {
    throw new Error(`Invalid backup: ${label} must be <= ${options.max}.`);
  }
  return value;
}

function assertBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new TypeError(`Invalid backup: ${label} must be a boolean.`);
  }
  return value;
}

function assertOptionalObjectArray(
  value: unknown,
  label: string,
): Record<string, unknown>[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((entry) => !isPlainObject(entry))) {
    throw new TypeError(
      `Invalid backup: ${label} must be an array of objects.`,
    );
  }
  return value as Record<string, unknown>[];
}

function assertOptionalArray(
  value: unknown,
  label: string,
  maxItems: number,
): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new TypeError(`Invalid backup: ${label} must be an array.`);
  }
  if (value.length > maxItems) {
    throw new Error(`Invalid backup: ${label} exceeds ${maxItems} rows.`);
  }
  return value;
}

function assertQuizRow(item: unknown, idx: number): QuizRow {
  if (!isPlainObject(item)) {
    throw new TypeError(`Invalid backup: quizzes[${idx}] must be an object.`);
  }
  const id = assertString(item.id, `quizzes[${idx}].id`, true);
  const title = assertString(item.title, `quizzes[${idx}].title`, true);
  const category = assertString(item.category, `quizzes[${idx}].category`);
  const description = assertString(
    item.description,
    `quizzes[${idx}].description`,
  );
  const difficulty = assertString(
    item.difficulty,
    `quizzes[${idx}].difficulty`,
  );
  const source = assertString(item.source, `quizzes[${idx}].source`);
  const createdAt = assertString(item.createdAt, `quizzes[${idx}].createdAt`);
  const updatedAt = assertString(item.updatedAt, `quizzes[${idx}].updatedAt`);

  let logo: string | undefined;
  if (item.logo !== undefined) {
    logo = assertString(item.logo, `quizzes[${idx}].logo`);
    if (logo.trim().length > 0 && !isSafeLogo(logo)) {
      throw new Error(`Invalid backup: quizzes[${idx}].logo is not safe.`);
    }
  }

  let tags: string[] | undefined;
  if (item.tags !== undefined) {
    if (
      !Array.isArray(item.tags) ||
      item.tags.some((t) => typeof t !== 'string')
    ) {
      throw new TypeError(
        `Invalid backup: quizzes[${idx}].tags must be a string array.`,
      );
    }
    tags = [...(item.tags as string[])];
  }

  return {
    category,
    createdAt,
    description,
    difficulty,
    id,
    ...(logo === undefined ? {} : { logo }),
    source,
    ...(tags === undefined ? {} : { tags }),
    title,
    updatedAt,
  };
}

function assertQuestionRow(
  item: unknown,
  idx: number,
  validQuizIds: Set<string>,
): QuizQuestionRecord {
  if (!isPlainObject(item)) {
    throw new TypeError(`Invalid backup: questions[${idx}] must be an object.`);
  }
  const id = assertString(item.id, `questions[${idx}].id`, true);
  const quizId = assertString(item.quizId, `questions[${idx}].quizId`, true);
  if (!validQuizIds.has(quizId)) {
    throw new Error(
      `Invalid backup: questions[${idx}].quizId '${quizId}' does not reference a quiz in backup.`,
    );
  }
  assertString(item.question, `questions[${idx}].question`, true);
  if (
    !Array.isArray(item.options) ||
    item.options.some((opt) => typeof opt !== 'string')
  ) {
    throw new TypeError(
      `Invalid backup: questions[${idx}].options must be a string array.`,
    );
  }
  if (
    !Array.isArray(item.correctIndices) ||
    item.correctIndices.some(
      (n) => typeof n !== 'number' || !Number.isInteger(n),
    )
  ) {
    throw new TypeError(
      `Invalid backup: questions[${idx}].correctIndices must be an integer array.`,
    );
  }
  const mediaType =
    item.mediaType === undefined
      ? 'none'
      : assertString(item.mediaType, `questions[${idx}].mediaType`);
  const mediaContent =
    item.mediaContent === undefined
      ? ''
      : assertString(item.mediaContent, `questions[${idx}].mediaContent`);
  if (
    (mediaType.trim().toLowerCase() === 'image_data' ||
      /^data:image\//i.test(mediaContent.trim())) &&
    !isSafeImageDataUrl(mediaContent)
  ) {
    throw new Error(
      `Invalid backup: questions[${idx}].mediaContent is not a safe image data URI.`,
    );
  }
  const points =
    item.points === undefined
      ? 1
      : assertFiniteNumber(item.points, `questions[${idx}].points`, { min: 0 });
  const wrongCount =
    item.wrongCount === undefined
      ? 0
      : assertFiniteNumber(item.wrongCount, `questions[${idx}].wrongCount`, {
          integer: true,
          min: 0,
        });
  const durationSeconds =
    item.durationSeconds === undefined
      ? 0
      : assertFiniteNumber(
          item.durationSeconds,
          `questions[${idx}].durationSeconds`,
          { min: 0 },
        );
  const orderNo =
    item.orderNo === undefined
      ? idx
      : assertFiniteNumber(item.orderNo, `questions[${idx}].orderNo`, {
          integer: true,
          min: 0,
        });

  return {
    ...(item as unknown as QuizQuestionRecord),
    durationSeconds,
    id,
    mediaContent,
    mediaType,
    orderNo,
    points,
    quizId,
    wrongCount,
  };
}

function assertAttemptRow(
  item: unknown,
  idx: number,
  validQuizIds: Set<string>,
): QuizAttemptRecord {
  if (!isPlainObject(item)) {
    throw new TypeError(`Invalid backup: attempts[${idx}] must be an object.`);
  }
  const id = assertString(item.id, `attempts[${idx}].id`, true);
  const quizId = assertString(item.quizId, `attempts[${idx}].quizId`, true);
  if (!validQuizIds.has(quizId)) {
    throw new Error(
      `Invalid backup: attempts[${idx}].quizId '${quizId}' does not reference a quiz in backup.`,
    );
  }
  const completedAt = assertString(
    item.completedAt,
    `attempts[${idx}].completedAt`,
    true,
  );
  const accuracyPct = assertFiniteNumber(
    item.accuracyPct,
    `attempts[${idx}].accuracyPct`,
    { max: 100, min: 0 },
  );
  const score = assertFiniteNumber(item.score, `attempts[${idx}].score`, {
    min: 0,
  });
  const maxScore = assertFiniteNumber(
    item.maxScore,
    `attempts[${idx}].maxScore`,
    { min: 0 },
  );
  const durationMs = assertFiniteNumber(
    item.durationMs,
    `attempts[${idx}].durationMs`,
    { min: 0 },
  );
  const correctCount =
    item.correctCount === undefined
      ? 0
      : assertFiniteNumber(item.correctCount, `attempts[${idx}].correctCount`, {
          integer: true,
          min: 0,
        });
  const totalQuestions =
    item.totalQuestions === undefined
      ? 0
      : assertFiniteNumber(
          item.totalQuestions,
          `attempts[${idx}].totalQuestions`,
          { integer: true, min: 0 },
        );
  return {
    ...(item as unknown as QuizAttemptRecord),
    accuracyPct,
    completedAt,
    correctCount,
    durationMs,
    id,
    maxScore,
    quizId,
    score,
    totalQuestions,
  };
}

function assertResponseRow(
  item: unknown,
  idx: number,
  validQuizIds: Set<string>,
): QuizResponseRow {
  if (!isPlainObject(item)) {
    throw new TypeError(`Invalid backup: responses[${idx}] must be an object.`);
  }
  const id = assertString(item.id, `responses[${idx}].id`, true);
  const attemptId = assertString(
    item.attemptId,
    `responses[${idx}].attemptId`,
    true,
  );
  const questionId = assertString(
    item.questionId,
    `responses[${idx}].questionId`,
    true,
  );
  const quizId = assertString(item.quizId, `responses[${idx}].quizId`, true);
  if (!validQuizIds.has(quizId)) {
    throw new Error(
      `Invalid backup: responses[${idx}].quizId '${quizId}' does not reference a quiz in backup.`,
    );
  }
  const isCorrect = assertBoolean(
    item.isCorrect,
    `responses[${idx}].isCorrect`,
  );
  if (
    !Array.isArray(item.selectedIndices) ||
    item.selectedIndices.some(
      (n) => typeof n !== 'number' || !Number.isInteger(n),
    )
  ) {
    throw new TypeError(
      `Invalid backup: responses[${idx}].selectedIndices must be an integer array.`,
    );
  }
  const responseMs = assertFiniteNumber(
    item.responseMs,
    `responses[${idx}].responseMs`,
    { min: 0 },
  );
  return {
    ...(item as unknown as QuizResponseRow),
    attemptId,
    id,
    isCorrect,
    questionId,
    quizId,
    responseMs,
    selectedIndices: [...(item.selectedIndices as number[])],
  };
}

function assertPackRow(
  item: unknown,
  idx: number,
  validQuizIds: Set<string>,
): PackRow {
  if (!isPlainObject(item)) {
    throw new TypeError(`Invalid backup: packs[${idx}] must be an object.`);
  }
  const id = assertString(item.id, `packs[${idx}].id`, true);
  const quizId = assertString(item.quizId, `packs[${idx}].quizId`, true);
  if (!validQuizIds.has(quizId)) {
    throw new Error(
      `Invalid backup: packs[${idx}].quizId '${quizId}' does not reference a quiz in backup.`,
    );
  }
  if (
    typeof item.version !== 'number' ||
    !Number.isInteger(item.version) ||
    item.version < 1
  ) {
    throw new Error(`Invalid backup: packs[${idx}].version must be >= 1.`);
  }
  const lessons = assertOptionalObjectArray(
    item.lessons,
    `packs[${idx}].lessons`,
  );
  const terms = assertOptionalObjectArray(item.terms, `packs[${idx}].terms`);
  const comparisons = assertOptionalObjectArray(
    item.comparisons,
    `packs[${idx}].comparisons`,
  );
  return {
    ...(item as unknown as PackRow),
    ...(comparisons === undefined ? {} : { comparisons }),
    id,
    ...(lessons === undefined ? {} : { lessons }),
    quizId,
    ...(terms === undefined ? {} : { terms }),
  };
}

/** Validates untrusted JSON backup input before touching IndexedDB. */
export function validateBackupPayload(raw: unknown): QuizBackupPayload {
  if (!isPlainObject(raw)) {
    throw new Error('Invalid backup file.');
  }
  if (hasUnsafePrototypeKey(raw)) {
    throw new Error('Invalid backup file: forbidden object key.');
  }
  if (raw.version !== 1) {
    throw new Error('Unsupported backup version. Expected version 1.');
  }
  let byteLength: number;
  try {
    byteLength = utf8ByteLength(JSON.stringify(raw));
  } catch (error) {
    throw new Error('Invalid backup file: unable to serialize payload.', {
      cause: error,
    });
  }
  if (byteLength > MAX_BACKUP_BYTES) {
    throw new Error(
      `Backup file exceeds maximum allowed size (${MAX_BACKUP_BYTES} bytes).`,
    );
  }
  if (!Array.isArray(raw.quizzes) || !Array.isArray(raw.questions)) {
    throw new TypeError('Backup file is missing quizzes or questions.');
  }
  if (raw.quizzes.length > MAX_BACKUP_QUIZZES) {
    throw new Error(
      `Invalid backup: quizzes exceeds ${MAX_BACKUP_QUIZZES} rows.`,
    );
  }
  if (raw.questions.length > MAX_BACKUP_QUESTIONS) {
    throw new Error(
      `Invalid backup: questions exceeds ${MAX_BACKUP_QUESTIONS} rows.`,
    );
  }

  const quizzes = raw.quizzes.map((item, idx) => assertQuizRow(item, idx));
  const validQuizIds = new Set(quizzes.map((q) => q.id));
  const questions = raw.questions.map((item, idx) =>
    assertQuestionRow(item, idx, validQuizIds),
  );
  const attempts = assertOptionalArray(
    raw.attempts,
    'attempts',
    MAX_BACKUP_ATTEMPTS,
  ).map((item, idx) => assertAttemptRow(item, idx, validQuizIds));
  const responses = assertOptionalArray(
    raw.responses,
    'responses',
    MAX_BACKUP_RESPONSES,
  ).map((item, idx) => assertResponseRow(item, idx, validQuizIds));
  const packs = assertOptionalArray(raw.packs, 'packs', MAX_BACKUP_PACKS).map(
    (item, idx) => assertPackRow(item, idx, validQuizIds),
  );
  const validQuestionIds = new Set(questions.map((q) => q.id));
  const bookmarks = assertOptionalArray(
    raw.bookmarks,
    'bookmarks',
    MAX_BACKUP_QUESTIONS,
  )
    .map((item, idx) => assertString(item, `bookmarks[${idx}]`, true))
    .filter((id) => validQuestionIds.has(id));

  return {
    attempts,
    bookmarks: bookmarks.length > 0 ? [...new Set(bookmarks)] : undefined,
    exportedAt:
      typeof raw.exportedAt === 'string'
        ? raw.exportedAt
        : new Date().toISOString(),
    packs,
    questions,
    quizzes,
    responses,
    version: 1,
  };
}

export async function exportAllQuizData(
  db: QuizDatabase = quizDb,
): Promise<QuizBackupPayload> {
  const [quizzes, questions, attempts, responses, packs, bookmarked] =
    await Promise.all([
      db.quizzes.toArray(),
      db.questions.toArray(),
      db.attempts.toArray(),
      db.responses.toArray(),
      db.packs.toArray(),
      loadBookmarkedQuestionIds(db),
    ]);
  const bookmarks = [...bookmarked];
  return {
    attempts,
    ...(bookmarks.length > 0 ? { bookmarks } : {}),
    exportedAt: new Date().toISOString(),
    packs,
    questions,
    quizzes,
    responses,
    version: 1,
  };
}

/** Validates and merges a full JSON backup back into IndexedDB without wiping unrelated quizzes. */
export async function importAllQuizData(
  raw: unknown,
  db: QuizDatabase = quizDb,
): Promise<{ questions: number; quizzes: number }> {
  const data = validateBackupPayload(raw);
  try {
    await db.transaction(
      'rw',
      [db.quizzes, db.questions, db.attempts, db.responses, db.packs, db.meta],
      async () => {
        if (data.quizzes.length > 0) {
          await db.quizzes.bulkPut(data.quizzes);
        }
        if (data.questions.length > 0) {
          await db.questions.bulkPut(data.questions);
        }
        if (data.attempts.length > 0) {
          await db.attempts.bulkPut(data.attempts);
        }
        if (data.responses.length > 0) {
          await db.responses.bulkPut(data.responses);
        }
        if (data.packs.length > 0) {
          await db.packs.bulkPut(data.packs);
        }
        if (data.bookmarks && data.bookmarks.length > 0) {
          const existing = await loadBookmarkedQuestionIds(db);
          for (const id of data.bookmarks) existing.add(id);
          await db.meta.put({
            key: BOOKMARKS_META_KEY,
            value: JSON.stringify({ ids: [...existing] }),
          });
        }
      },
    );
  } catch (error) {
    throw classifyStorageError(error);
  }
  notifyQuizChanged();
  return {
    questions: data.questions.length,
    quizzes: data.quizzes.length,
  };
}

export interface JsonImportSummary {
  firstQuizId: string;
  firstTitle: string;
  kind: 'backup' | 'pack';
  questions: number;
  quizzes: number;
}

/** Extracts a Quiz Pack payload from raw JSON (strips derived fields like question_count). */
export function toHubPackInput(raw: unknown): HubPackInput | null {
  if (!isPlainObject(raw) || hasUnsafePrototypeKey(raw) || raw.version === 1) {
    return null;
  }
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.title !== 'string' ||
    !raw.title.trim() ||
    !Array.isArray(raw.questions)
  ) {
    return null;
  }
  return {
    category:
      typeof raw.category === 'string' && raw.category.trim()
        ? raw.category
        : 'general',
    ...(Array.isArray(raw.comparisons) ? { comparisons: raw.comparisons } : {}),
    description: typeof raw.description === 'string' ? raw.description : '',
    difficulty:
      typeof raw.difficulty === 'string' && raw.difficulty.trim()
        ? raw.difficulty
        : 'medium',
    id: raw.id,
    language:
      typeof raw.language === 'string' && raw.language.trim()
        ? raw.language
        : 'en',
    ...(Array.isArray(raw.lessons) ? { lessons: raw.lessons } : {}),
    ...(typeof raw.logo === 'string' && raw.logo.trim()
      ? { logo: raw.logo }
      : {}),
    questions: raw.questions,
    ...(typeof raw.slug === 'string' && raw.slug.trim()
      ? { slug: raw.slug }
      : {}),
    sourcePrefix: 'local',
    ...(Array.isArray(raw.tags)
      ? { tags: raw.tags.filter((t): t is string => typeof t === 'string') }
      : {}),
    ...(Array.isArray(raw.terms) ? { terms: raw.terms } : {}),
    title: raw.title,
    version:
      typeof raw.version === 'number' &&
      Number.isInteger(raw.version) &&
      raw.version >= 1
        ? raw.version
        : 1,
  };
}

/** True when parsed JSON matches either a v1 backup archive or a standalone quiz pack object. */
export function isBackupOrPackJson(raw: unknown): boolean {
  if (!isPlainObject(raw) || hasUnsafePrototypeKey(raw)) return false;
  return raw.version === 1 || toHubPackInput(raw) !== null;
}

/** Single import entrypoint for both v1 backup JSON archives and standalone quiz pack JSON files. */
export async function importJsonPayload(
  raw: unknown,
  adapters: {
    importAllQuizData: (
      payload: unknown,
    ) => Promise<{ questions: number; quizzes: number }>;
    installPack: (
      pack: HubPackInput,
    ) => Promise<{ quizId: string; version: number }>;
  },
): Promise<JsonImportSummary> {
  if (isPlainObject(raw) && !hasUnsafePrototypeKey(raw) && raw.version === 1) {
    const summary = await adapters.importAllQuizData(raw);
    const firstQuiz = Array.isArray(raw.quizzes) ? raw.quizzes[0] : undefined;
    return {
      firstQuizId:
        isPlainObject(firstQuiz) && typeof firstQuiz.id === 'string'
          ? firstQuiz.id
          : '',
      firstTitle:
        isPlainObject(firstQuiz) && typeof firstQuiz.title === 'string'
          ? firstQuiz.title
          : '',
      kind: 'backup',
      questions: summary.questions,
      quizzes: summary.quizzes,
    };
  }
  const pack = toHubPackInput(raw);
  if (pack) {
    const installed = await adapters.installPack(pack);
    return {
      firstQuizId: installed.quizId,
      firstTitle: pack.title,
      kind: 'pack',
      questions: Array.isArray(pack.questions) ? pack.questions.length : 0,
      quizzes: 1,
    };
  }
  throw new Error(
    'Unsupported JSON format. Expected a v1 backup or a quiz pack ({ id, title, questions }).',
  );
}

/** Validates an https:// JSON URL and converts GitHub blob links to raw URLs. */
export function normalizeBackupJsonUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid https:// JSON URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only https:// JSON URLs are supported.');
  }
  if (parsed.hostname === 'github.com') {
    const match = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(parsed.pathname);
    if (match) {
      return `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}`;
    }
  }
  parsed.hash = '';
  return parsed.toString();
}

async function readResponseTextBounded(
  res: Response,
  maxBytes: number,
): Promise<string> {
  const contentLength = res.headers?.get?.('content-length');
  if (contentLength) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error(
        `Backup file exceeds maximum allowed size (${maxBytes} bytes).`,
      );
    }
  }
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error(
            `Backup file exceeds maximum allowed size (${maxBytes} bytes).`,
          );
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8').decode(merged);
  }
  const text = await res.text();
  if (utf8ByteLength(text) > maxBytes) {
    throw new Error(
      `Backup file exceeds maximum allowed size (${maxBytes} bytes).`,
    );
  }
  return text;
}

/** Downloads and parses a backup JSON file from an https:// URL (with size cap and timeout). */
export async function fetchBackupJsonFromUrl(
  rawUrl: string,
  options: {
    fetchImpl?: typeof globalThis.fetch;
    maxBytes?: number;
    timeoutMs?: number;
  } = {},
): Promise<unknown> {
  const targetUrl = normalizeBackupJsonUrl(rawUrl);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const maxBytes = options.maxBytes ?? MAX_BACKUP_BYTES;
  const timeoutMs = options.timeoutMs ?? BACKUP_FETCH_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(targetUrl, {
      headers: { Accept: 'application/json, text/plain;q=0.9, */*;q=0.8' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Could not download JSON (HTTP ${res.status}).`);
    }
    const text = await readResponseTextBounded(res, maxBytes);
    try {
      return JSON.parse(text) as unknown;
    } catch (error) {
      throw new Error('URL did not return valid JSON.', { cause: error });
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Request timed out while loading JSON URL.', {
        cause: error,
      });
    }
    if (
      error instanceof Error &&
      /^(Could not download|Backup file exceeds|URL did not return)/.test(
        error.message,
      )
    ) {
      throw error;
    }
    throw new Error('Could not fetch JSON URL (check link or CORS).', {
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }
}

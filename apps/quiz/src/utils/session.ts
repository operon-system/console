import type { QuizQuestionRecord } from '@operon/quiz-core';

import {
  hasUnsafePrototypeKey,
  isPlainObject,
  removeStorageKey,
  writeStorageJson,
} from './storage';

export { QUICK_SESSION_COUNTS } from './constants';

export interface PlayQuestionItem {
  /** Maps displayed option index -> original index in question.options */
  optionOrder: number[];
  question: QuizQuestionRecord;
}

export type PlayQuestionKind = 'code' | 'multi';

export type PlaySourceMode = 'all' | 'mistakes' | 'unseen';

export interface PlaySessionOptions {
  count?: number;
  examMode?: boolean;
  kind?: PlayQuestionKind;
  limitMinutes?: number;
  seed?: string;
  shuffle?: boolean;
  shuffleOptions?: boolean;
  shuffleQuestions?: boolean;
  source?: PlaySourceMode;
}

/** Deterministic seeded PRNG (Mulberry32) so matching exam codes generate identical papers. */
export function createSeededRng(seedText: string): () => number {
  let h = 2_166_136_261;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.codePointAt(i) ?? 0;
    h = Math.imul(h, 16_777_619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 1_831_565_813) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function shuffleArray<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const current = copy[i];
    const swap = copy[j];
    if (current !== undefined && swap !== undefined) {
      copy[i] = swap;
      copy[j] = current;
    }
  }
  return copy;
}

/** Builds a solo, filtered, or seeded play session with independent question/option shuffling. */
export function buildPlaySession(
  questions: readonly QuizQuestionRecord[],
  options: PlaySessionOptions = {},
  rng?: () => number,
): PlayQuestionItem[] {
  const activeRng =
    rng ?? (options.seed ? createSeededRng(options.seed) : Math.random);
  const shuffleQ = options.shuffleQuestions ?? Boolean(options.shuffle);
  const shuffleO = options.shuffleOptions ?? Boolean(options.shuffle);
  const ordered = shuffleQ
    ? shuffleArray(questions, activeRng)
    : [...questions];
  const limit =
    typeof options.count === 'number' &&
    Number.isInteger(options.count) &&
    options.count > 0 &&
    options.count < ordered.length
      ? options.count
      : ordered.length;

  return ordered.slice(0, limit).map((question) => {
    const baseOrder = question.options.map((_, idx) => idx);
    return {
      optionOrder: shuffleO ? shuffleArray(baseOrder, activeRng) : baseOrder,
      question,
    };
  });
}

/** Maps displayed option indices back to original indices expected by quiz-repo grading. */
export function toOriginalIndices(
  selectedDisplayIndices: readonly number[],
  optionOrder: readonly number[],
): number[] {
  const mapped = new Set<number>();
  for (const displayIdx of selectedDisplayIndices) {
    const originalIdx = optionOrder[displayIdx];
    if (originalIdx !== undefined) mapped.add(originalIdx);
  }
  return [...mapped].toSorted((a, b) => a - b);
}

/** Parses session configuration URL query params safely while staying backward-compatible with `shuffle=1`. */
export function parsePlaySessionOptions(
  query: Record<string, unknown>,
): PlaySessionOptions {
  const rawCount =
    typeof query.count === 'string'
      ? Number.parseInt(query.count, 10)
      : Number.NaN;
  const count =
    Number.isInteger(rawCount) && rawCount > 0 ? rawCount : undefined;
  const explicitNoShuffle = query.shuffle === '0' || query.shuffle === 'false';
  const legacyShuffle =
    query.shuffle === '1' || query.shuffle === 'true' || count !== undefined;
  const shuffleQuestions =
    typeof query.shuffleQ === 'string'
      ? query.shuffleQ === '1' || query.shuffleQ === 'true'
      : legacyShuffle;
  // Default to shuffling options (A–E) on every session to prevent rote memorization
  // unless the caller/URL explicitly opts out via shuffleO=0 or shuffle=0.
  const shuffleOptions =
    typeof query.shuffleO === 'string'
      ? query.shuffleO === '1' || query.shuffleO === 'true'
      : !explicitNoShuffle;
  const rawLimit =
    typeof query.limit === 'string'
      ? Number.parseInt(query.limit, 10)
      : Number.NaN;
  const limitMinutes =
    Number.isInteger(rawLimit) && rawLimit > 0 ? rawLimit : undefined;
  const seed =
    typeof query.seed === 'string' && query.seed.trim()
      ? query.seed.trim().slice(0, 24)
      : undefined;
  const source: PlaySourceMode =
    query.source === 'mistakes' || query.source === 'unseen'
      ? query.source
      : 'all';
  const kind: PlayQuestionKind | undefined =
    query.kind === 'code' || query.kind === 'multi' ? query.kind : undefined;
  const examMode = query.exam === '1' || query.exam === 'true';
  return {
    count,
    examMode: examMode || undefined,
    kind,
    limitMinutes,
    seed,
    shuffle: shuffleQuestions || shuffleOptions,
    shuffleOptions,
    shuffleQuestions,
    source: source === 'all' ? undefined : source,
  };
}

export function buildPlayQueryParams(
  options: PlaySessionOptions,
): Record<string, string> {
  const q: Record<string, string> = {};
  if (options.count && options.count > 0) q.count = String(options.count);
  if (options.kind) q.kind = options.kind;
  if (options.shuffleQuestions !== undefined) {
    q.shuffleQ = options.shuffleQuestions ? '1' : '0';
  }
  if (options.shuffleOptions !== undefined) {
    q.shuffleO = options.shuffleOptions ? '1' : '0';
  }
  if (options.shuffleQuestions || options.shuffleOptions) q.shuffle = '1';
  if (options.source && options.source !== 'all') q.source = options.source;
  if (options.examMode) q.exam = '1';
  if (options.seed?.trim()) q.seed = options.seed.trim();
  if (options.limitMinutes && options.limitMinutes > 0) {
    q.limit = String(options.limitMinutes);
  }
  return q;
}

/** Formats elapsed quiz duration as MM:SS (or H:MM:SS after 1 hour). */
export function formatElapsedTimer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/** Returns the default selected count for a quiz card (20 for large pools, 0 = all otherwise). */
export function defaultQuizCount(totalQuestions: number): number {
  return totalQuestions >= 60 ? 20 : 0;
}

const PLAY_SESSION_STORAGE_PREFIX = 'operon-quiz-play-session:v1:';
const PLAY_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface PersistedPlaySession {
  checkedMap: Record<string, boolean>;
  currentIndex: number;
  elapsedMs: number;
  flaggedMap?: Record<string, boolean>;
  items: { optionOrder: number[]; questionId: string }[];
  responseMsMap: Record<string, number>;
  savedAt: number;
  selectedMap: Record<string, number[]>;
  totalAvailable: number;
}

export interface RestoredPlaySession {
  checkedMap: Record<string, boolean>;
  currentIndex: number;
  elapsedMs: number;
  flaggedMap: Record<string, boolean>;
  items: PlayQuestionItem[];
  responseMsMap: Record<string, number>;
  selectedMap: Record<string, number[]>;
  totalAvailable: number;
}

export function buildPlaySessionStorageKey(
  quizId: string,
  mode: 'review_mistakes' | 'solo',
  options: PlaySessionOptions,
): string {
  const encodedQuizId = encodeURIComponent(quizId);
  const countPart = options.count ?? 'all';
  const shuffleQ = options.shuffleQuestions ?? Boolean(options.shuffle);
  const shuffleO = options.shuffleOptions ?? Boolean(options.shuffle);
  const shufflePart = `${shuffleQ ? '1' : '0'}${shuffleO ? '1' : '0'}`;
  const extra = [
    options.examMode ? 'ex1' : '',
    options.source && options.source !== 'all' ? options.source : '',
    options.limitMinutes && options.limitMinutes > 0
      ? `lm${options.limitMinutes}`
      : '',
    options.seed ? `s${encodeURIComponent(options.seed)}` : '',
  ]
    .filter(Boolean)
    .join('-');
  return extra
    ? `${PLAY_SESSION_STORAGE_PREFIX}${encodedQuizId}:${mode}:${countPart}:${shufflePart}:${extra}`
    : `${PLAY_SESSION_STORAGE_PREFIX}${encodedQuizId}:${mode}:${countPart}:${shufflePart}`;
}

/** Reconstructs play options from a saved session summary key without leaking key syntax to callers. */
export function parseSessionOptionsFromSummary(
  quizId: string,
  session: InProgressSessionSummary,
): PlaySessionOptions {
  const options: PlaySessionOptions = {
    count: session.count,
  };
  const prefix = `${PLAY_SESSION_STORAGE_PREFIX}${encodeURIComponent(quizId)}:`;
  if (!session.storageKey.startsWith(prefix)) {
    if (session.shuffle) {
      options.shuffleQuestions = true;
      options.shuffleOptions = true;
    }
    return options;
  }
  const parts = session.storageKey.slice(prefix.length).split(':');
  const shufflePart = parts[2] ?? '';
  if (/^[01]{2}$/.test(shufflePart)) {
    options.shuffleQuestions = shufflePart[0] === '1';
    options.shuffleOptions = shufflePart[1] === '1';
  } else if (session.shuffle) {
    options.shuffleQuestions = true;
    options.shuffleOptions = true;
  } else {
    options.shuffleQuestions = false;
    options.shuffleOptions = false;
  }

  let rest = parts.slice(3).join(':');
  if (rest === 'ex1' || rest.startsWith('ex1-')) {
    options.examMode = true;
    rest = rest.slice(3).replace(/^-/, '');
  }
  if (rest === 'mistakes' || rest.startsWith('mistakes-')) {
    options.source = 'mistakes';
    rest = rest.slice('mistakes'.length).replace(/^-/, '');
  } else if (rest === 'unseen' || rest.startsWith('unseen-')) {
    options.source = 'unseen';
    rest = rest.slice('unseen'.length).replace(/^-/, '');
  }
  const limitMatch = /^lm(\d+)(?:-|$)/.exec(rest);
  if (limitMatch?.[1]) {
    const limit = Number.parseInt(limitMatch[1], 10);
    if (Number.isInteger(limit) && limit > 0) options.limitMinutes = limit;
    rest = rest.slice(limitMatch[0].length);
  }
  if (rest.startsWith('s') && rest.length > 1) {
    const rawSeed = rest.slice(1);
    try {
      options.seed = decodeURIComponent(rawSeed);
    } catch {
      options.seed = rawSeed;
    }
  }
  return options;
}

function isValidOptionOrder(
  order: unknown,
  optionCount: number,
): order is number[] {
  if (!Array.isArray(order) || order.length !== optionCount) return false;
  const seen = new Set<number>();
  for (const val of order) {
    if (
      typeof val !== 'number' ||
      !Number.isInteger(val) ||
      val < 0 ||
      val >= optionCount ||
      seen.has(val)
    ) {
      return false;
    }
    seen.add(val);
  }
  return seen.size === optionCount;
}

function sanitizeBooleanMap(raw: unknown): Record<string, boolean> {
  if (!isPlainObject(raw) || hasUnsafePrototypeKey(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'boolean') out[key] = value;
  }
  return out;
}

function sanitizeNumberMap(raw: unknown): Record<string, number> {
  if (!isPlainObject(raw) || hasUnsafePrototypeKey(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      out[key] = value;
    }
  }
  return out;
}

function sanitizeSelectedMap(raw: unknown): Record<string, number[]> {
  if (!isPlainObject(raw) || hasUnsafePrototypeKey(raw)) return {};
  const out: Record<string, number[]> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!Array.isArray(value)) continue;
    const valid = value.filter(
      (idx): idx is number =>
        typeof idx === 'number' && Number.isInteger(idx) && idx >= 0,
    );
    out[key] = valid;
  }
  return out;
}

/** Removes expired or corrupt saved play sessions across all quizzes. */
export function sweepExpiredPlaySessions(nowMs = Date.now()): number {
  const storage = globalThis.localStorage;
  if (!storage) return 0;
  let removed = 0;
  try {
    const staleKeys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(PLAY_SESSION_STORAGE_PREFIX)) continue;
      const raw = storage.getItem(key);
      if (!raw) {
        staleKeys.push(key);
        continue;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        if (
          !isPlainObject(parsed) ||
          hasUnsafePrototypeKey(parsed) ||
          typeof parsed.savedAt !== 'number' ||
          !Number.isFinite(parsed.savedAt) ||
          nowMs - parsed.savedAt > PLAY_SESSION_TTL_MS
        ) {
          staleKeys.push(key);
        }
      } catch {
        staleKeys.push(key);
      }
    }
    for (const key of staleKeys) {
      storage.removeItem(key);
      removed += 1;
    }
  } catch {
    return removed;
  }
  return removed;
}

export function savePlaySession(
  storageKey: string,
  session: {
    checkedMap: Record<string, boolean>;
    currentIndex: number;
    elapsedMs: number;
    flaggedMap?: Record<string, boolean>;
    items: readonly PlayQuestionItem[];
    responseMsMap: Record<string, number>;
    selectedMap: Record<string, number[]>;
    totalAvailable: number;
  },
  nowMs = Date.now(),
): void {
  sweepExpiredPlaySessions(nowMs);
  const payload: PersistedPlaySession = {
    checkedMap: session.checkedMap,
    currentIndex: session.currentIndex,
    elapsedMs: Math.max(0, Math.round(session.elapsedMs)),
    flaggedMap: session.flaggedMap ?? {},
    items: session.items.map((item) => ({
      optionOrder: [...item.optionOrder],
      questionId: item.question.id,
    })),
    responseMsMap: session.responseMsMap,
    savedAt: nowMs,
    selectedMap: session.selectedMap,
    totalAvailable: session.totalAvailable,
  };
  writeStorageJson(storageKey, payload);
}

export function clearPlaySession(storageKey: string): void {
  removeStorageKey(storageKey);
}

export interface InProgressSessionSummary {
  count?: number;
  currentIndex: number;
  mode: 'review_mistakes' | 'solo';
  savedAt: number;
  shuffle: boolean;
  storageKey: string;
  total: number;
}

function parseSessionSummaryEntry(
  key: string,
  suffix: string,
  raw: string,
  nowMs: number,
): InProgressSessionSummary | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainObject(parsed) || hasUnsafePrototypeKey(parsed)) return null;
  if (
    typeof parsed.savedAt !== 'number' ||
    !Number.isFinite(parsed.savedAt) ||
    nowMs - parsed.savedAt > PLAY_SESSION_TTL_MS ||
    !Array.isArray(parsed.items) ||
    parsed.items.length === 0
  ) {
    return null;
  }
  const parts = suffix.split(':');
  const mode: 'review_mistakes' | 'solo' =
    parts[0] === 'review_mistakes' ? 'review_mistakes' : 'solo';
  const countPart = parts[1];
  const count =
    countPart && countPart !== 'all'
      ? Number.parseInt(countPart, 10)
      : undefined;
  const shufflePart = parts[2];
  const shuffle =
    shufflePart === '1' ||
    shufflePart === '10' ||
    shufflePart === '01' ||
    shufflePart === '11';
  return {
    count: Number.isInteger(count) && (count ?? 0) > 0 ? count : undefined,
    currentIndex:
      typeof parsed.currentIndex === 'number' &&
      Number.isInteger(parsed.currentIndex)
        ? Math.min(Math.max(0, parsed.currentIndex), parsed.items.length - 1)
        : 0,
    mode,
    savedAt: parsed.savedAt,
    shuffle,
    storageKey: key,
    total: parsed.items.length,
  };
}

/** Collects the freshest valid in-progress session per quiz in a single localStorage scan. */
export function collectInProgressSessions(
  nowMs = Date.now(),
): Record<string, InProgressSessionSummary> {
  const storage = globalThis.localStorage;
  if (!storage) return {};
  sweepExpiredPlaySessions(nowMs);
  const result: Record<string, InProgressSessionSummary> = {};
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(PLAY_SESSION_STORAGE_PREFIX)) continue;
      const rest = key.slice(PLAY_SESSION_STORAGE_PREFIX.length);
      const colonIdx = rest.indexOf(':');
      if (colonIdx <= 0) continue;
      const raw = storage.getItem(key);
      if (!raw) continue;
      const candidate = parseSessionSummaryEntry(
        key,
        rest.slice(colonIdx + 1),
        raw,
        nowMs,
      );
      if (!candidate) continue;
      const quizId = decodeURIComponent(rest.slice(0, colonIdx));
      const existing = result[quizId];
      if (!existing || candidate.savedAt > existing.savedAt) {
        result[quizId] = candidate;
      }
    }
  } catch {
    return {};
  }
  return result;
}

/** Finds the freshest valid in-progress session saved in localStorage for a quiz. */
export function findInProgressSession(
  quizId: string,
  nowMs = Date.now(),
): InProgressSessionSummary | null {
  const storage = globalThis.localStorage;
  if (!storage) return null;
  sweepExpiredPlaySessions(nowMs);
  const prefix = `${PLAY_SESSION_STORAGE_PREFIX}${encodeURIComponent(quizId)}:`;
  let freshest: InProgressSessionSummary | null = null;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const raw = storage.getItem(key);
      if (!raw) continue;
      const candidate = parseSessionSummaryEntry(
        key,
        key.slice(prefix.length),
        raw,
        nowMs,
      );
      if (candidate && (!freshest || candidate.savedAt > freshest.savedAt)) {
        freshest = candidate;
      }
    }
  } catch {
    return null;
  }
  return freshest;
}

/** Removes all saved in-progress sessions for a quiz. */
export function clearQuizSessions(quizId: string): void {
  const storage = globalThis.localStorage;
  if (!storage) return;
  const prefix = `${PLAY_SESSION_STORAGE_PREFIX}${encodeURIComponent(quizId)}:`;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key?.startsWith(prefix)) keysToRemove.push(key);
    }
    for (const key of keysToRemove) storage.removeItem(key);
  } catch {
    // Ignore storage failures.
  }
}

/** Restores an in-progress session when valid and fresh; clears stale/corrupt entries. */
export function loadPlaySession(
  storageKey: string,
  availableQuestions: readonly QuizQuestionRecord[],
  nowMs = Date.now(),
): null | RestoredPlaySession {
  let raw: null | string;
  try {
    raw = globalThis.localStorage?.getItem(storageKey) ?? null;
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      !isPlainObject(parsed) ||
      hasUnsafePrototypeKey(parsed) ||
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt) ||
      nowMs - parsed.savedAt > PLAY_SESSION_TTL_MS ||
      !Array.isArray(parsed.items) ||
      parsed.items.length === 0
    ) {
      clearPlaySession(storageKey);
      return null;
    }

    const byId = new Map(availableQuestions.map((q) => [q.id, q]));
    const items: PlayQuestionItem[] = [];
    for (const entry of parsed.items) {
      if (!isPlainObject(entry) || typeof entry.questionId !== 'string') {
        clearPlaySession(storageKey);
        return null;
      }
      const question = byId.get(entry.questionId);
      if (
        !question ||
        !isValidOptionOrder(entry.optionOrder, question.options.length)
      ) {
        clearPlaySession(storageKey);
        return null;
      }
      items.push({ optionOrder: entry.optionOrder, question });
    }

    const rawIndex =
      typeof parsed.currentIndex === 'number' &&
      Number.isInteger(parsed.currentIndex)
        ? parsed.currentIndex
        : 0;
    const currentIndex = Math.min(Math.max(0, rawIndex), items.length - 1);

    return {
      checkedMap: sanitizeBooleanMap(parsed.checkedMap),
      currentIndex,
      elapsedMs:
        typeof parsed.elapsedMs === 'number' &&
        Number.isFinite(parsed.elapsedMs) &&
        parsed.elapsedMs >= 0
          ? parsed.elapsedMs
          : 0,
      flaggedMap: sanitizeBooleanMap(parsed.flaggedMap),
      items,
      responseMsMap: sanitizeNumberMap(parsed.responseMsMap),
      selectedMap: sanitizeSelectedMap(parsed.selectedMap),
      totalAvailable:
        typeof parsed.totalAvailable === 'number' &&
        Number.isFinite(parsed.totalAvailable) &&
        parsed.totalAvailable > 0
          ? parsed.totalAvailable
          : availableQuestions.length,
    };
  } catch {
    clearPlaySession(storageKey);
    return null;
  }
}

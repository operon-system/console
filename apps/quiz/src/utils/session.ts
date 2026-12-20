import type { QuizQuestionRecord } from '@operon/quiz-core';

import { isAnswerCorrect } from '@operon/quiz-core';

export interface PlayQuestionItem {
  /** Maps displayed option index -> original index in question.options */
  optionOrder: number[];
  question: QuizQuestionRecord;
}

export type PlaySourceMode = 'all' | 'mistakes' | 'unseen';

export interface PlaySessionOptions {
  count?: number;
  examMode?: boolean;
  limitMinutes?: number;
  seed?: string;
  shuffle?: boolean;
  shuffleOptions?: boolean;
  shuffleQuestions?: boolean;
  source?: PlaySourceMode;
}

export const QUICK_SESSION_COUNTS = [20, 30, 40] as const;

/** Deterministic seeded PRNG (Mulberry32) so matching exam codes generate identical papers. */
export function createSeededRng(seedText: string): () => number {
  let h = 2_166_136_261;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.codePointAt(i) ?? 0;
    h = Math.imul(h, 16_777_619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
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

/** Grades the displayed selection by mapping indices back to the original question. */
export function isDisplayedAnswerCorrect(
  item: PlayQuestionItem,
  selectedDisplayIndices: readonly number[],
): boolean {
  const originalSelected = toOriginalIndices(
    selectedDisplayIndices,
    item.optionOrder,
  );
  return isAnswerCorrect(item.question, originalSelected);
}

/** Returns true when a displayed option index corresponds to a correct original option. */
export function isDisplayedOptionCorrect(
  item: PlayQuestionItem,
  displayIdx: number,
): boolean {
  const originalIdx = item.optionOrder[displayIdx];
  return (
    originalIdx !== undefined &&
    item.question.correctIndices.includes(originalIdx)
  );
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
  const legacyShuffle =
    query.shuffle === '1' || query.shuffle === 'true' || count !== undefined;
  const shuffleQuestions =
    typeof query.shuffleQ === 'string'
      ? query.shuffleQ === '1' || query.shuffleQ === 'true'
      : legacyShuffle;
  const shuffleOptions =
    typeof query.shuffleO === 'string'
      ? query.shuffleO === '1' || query.shuffleO === 'true'
      : legacyShuffle;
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
  const examMode = query.exam === '1' || query.exam === 'true';
  return {
    count,
    examMode: examMode || undefined,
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
  const countPart = options.count ?? 'all';
  const shufflePart = options.shuffle ? '1' : '0';
  const extra = [
    options.examMode ? 'ex1' : '',
    options.source && options.source !== 'all' ? options.source : '',
    options.seed ? `s${options.seed}` : '',
  ]
    .filter(Boolean)
    .join('-');
  return extra
    ? `${PLAY_SESSION_STORAGE_PREFIX}${quizId}:${mode}:${countPart}:${shufflePart}:${extra}`
    : `${PLAY_SESSION_STORAGE_PREFIX}${quizId}:${mode}:${countPart}:${shufflePart}`;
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
  try {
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
    globalThis.localStorage?.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
}

export function clearPlaySession(storageKey: string): void {
  try {
    globalThis.localStorage?.removeItem(storageKey);
  } catch {
    // Ignore storage failures.
  }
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

/** Finds the freshest valid in-progress session saved in localStorage for a quiz. */
export function findInProgressSession(
  quizId: string,
  nowMs = Date.now(),
): InProgressSessionSummary | null {
  const storage = globalThis.localStorage;
  if (!storage) return null;
  const prefix = `${PLAY_SESSION_STORAGE_PREFIX}${quizId}:`;
  let freshest: InProgressSessionSummary | null = null;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<PersistedPlaySession>;
      if (
        typeof parsed.savedAt !== 'number' ||
        nowMs - parsed.savedAt > PLAY_SESSION_TTL_MS ||
        !Array.isArray(parsed.items) ||
        parsed.items.length === 0
      ) {
        continue;
      }
      const parts = key.slice(prefix.length).split(':');
      const mode: 'review_mistakes' | 'solo' =
        parts[0] === 'review_mistakes' ? 'review_mistakes' : 'solo';
      const countPart = parts[1];
      const count =
        countPart && countPart !== 'all'
          ? Number.parseInt(countPart, 10)
          : undefined;
      const shuffle = parts[2] === '1';
      const candidate: InProgressSessionSummary = {
        count: Number.isInteger(count) && (count ?? 0) > 0 ? count : undefined,
        currentIndex:
          typeof parsed.currentIndex === 'number' &&
          Number.isInteger(parsed.currentIndex)
            ? Math.min(
                Math.max(0, parsed.currentIndex),
                parsed.items.length - 1,
              )
            : 0,
        mode,
        savedAt: parsed.savedAt,
        shuffle,
        storageKey: key,
        total: parsed.items.length,
      };
      if (!freshest || candidate.savedAt > freshest.savedAt) {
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
  const prefix = `${PLAY_SESSION_STORAGE_PREFIX}${quizId}:`;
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
    const parsed = JSON.parse(raw) as Partial<PersistedPlaySession>;
    if (
      typeof parsed.savedAt !== 'number' ||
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
      if (!entry || typeof entry.questionId !== 'string') {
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
      checkedMap:
        parsed.checkedMap && typeof parsed.checkedMap === 'object'
          ? parsed.checkedMap
          : {},
      currentIndex,
      elapsedMs:
        typeof parsed.elapsedMs === 'number' &&
        Number.isFinite(parsed.elapsedMs) &&
        parsed.elapsedMs >= 0
          ? parsed.elapsedMs
          : 0,
      flaggedMap:
        parsed.flaggedMap && typeof parsed.flaggedMap === 'object'
          ? parsed.flaggedMap
          : {},
      items,
      responseMsMap:
        parsed.responseMsMap && typeof parsed.responseMsMap === 'object'
          ? parsed.responseMsMap
          : {},
      selectedMap:
        parsed.selectedMap && typeof parsed.selectedMap === 'object'
          ? parsed.selectedMap
          : {},
      totalAvailable:
        typeof parsed.totalAvailable === 'number' && parsed.totalAvailable > 0
          ? parsed.totalAvailable
          : availableQuestions.length,
    };
  } catch {
    clearPlaySession(storageKey);
    return null;
  }
}

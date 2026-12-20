export const STREAK_STORAGE_KEY = 'operon-quiz-streak:v1';

export interface StreakState {
  lastDate: string;
  streakDays: number;
  todayQuestions: number;
}

export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPreviousDateKey(date: Date): string {
  const prev = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - 1,
  );
  return formatLocalDateKey(prev);
}

function readRawState(): null | StreakState {
  try {
    const raw = globalThis.localStorage.getItem(STREAK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StreakState>;
    if (
      typeof parsed.lastDate !== 'string' ||
      !Number.isFinite(parsed.streakDays) ||
      !Number.isFinite(parsed.todayQuestions)
    ) {
      return null;
    }
    return {
      lastDate: parsed.lastDate,
      streakDays: Math.max(0, Math.floor(parsed.streakDays ?? 0)),
      todayQuestions: Math.max(0, Math.floor(parsed.todayQuestions ?? 0)),
    };
  } catch {
    return null;
  }
}

export function getStreakSummary(now: Date = new Date()): {
  activeToday: boolean;
  streakDays: number;
  todayQuestions: number;
} {
  const state = readRawState();
  if (!state) return { activeToday: false, streakDays: 0, todayQuestions: 0 };

  const today = formatLocalDateKey(now);
  const yesterday = getPreviousDateKey(now);

  if (state.lastDate === today) {
    return {
      activeToday: true,
      streakDays: state.streakDays,
      todayQuestions: state.todayQuestions,
    };
  }
  if (state.lastDate === yesterday) {
    return {
      activeToday: false,
      streakDays: state.streakDays,
      todayQuestions: 0,
    };
  }
  return { activeToday: false, streakDays: 0, todayQuestions: 0 };
}

export function recordStreakActivity(
  questionCount: number,
  now: Date = new Date(),
): StreakState {
  const safeCount = Math.max(0, Math.floor(questionCount));
  const today = formatLocalDateKey(now);
  const yesterday = getPreviousDateKey(now);
  const current = readRawState();

  let next: StreakState;
  if (safeCount === 0) {
    next = current ?? { lastDate: '', streakDays: 0, todayQuestions: 0 };
  } else if (current?.lastDate === today) {
    next = {
      lastDate: today,
      streakDays: Math.max(1, current.streakDays),
      todayQuestions: current.todayQuestions + safeCount,
    };
  } else if (current?.lastDate === yesterday) {
    next = {
      lastDate: today,
      streakDays: Math.max(1, current.streakDays) + 1,
      todayQuestions: safeCount,
    };
  } else {
    next = {
      lastDate: today,
      streakDays: 1,
      todayQuestions: safeCount,
    };
  }

  try {
    globalThis.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore private-mode or storage quota errors.
  }
  return next;
}

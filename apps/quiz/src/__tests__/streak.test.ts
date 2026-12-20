import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getStreakSummary,
  recordStreakActivity,
  STREAK_STORAGE_KEY,
} from '../utils/streak';

describe('local streak tracker', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts at zero, increments within same day and across consecutive days, resets after gap', () => {
    const day1 = new Date(2026, 11, 18, 9, 0, 0);
    const day2 = new Date(2026, 11, 19, 10, 0, 0);
    const day5 = new Date(2026, 11, 22, 8, 0, 0);

    expect(getStreakSummary(day1)).toEqual({
      activeToday: false,
      streakDays: 0,
      todayQuestions: 0,
    });

    recordStreakActivity(12, day1);
    recordStreakActivity(8, day1);
    expect(getStreakSummary(day1)).toEqual({
      activeToday: true,
      streakDays: 1,
      todayQuestions: 20,
    });

    expect(getStreakSummary(day2)).toEqual({
      activeToday: false,
      streakDays: 1,
      todayQuestions: 0,
    });

    recordStreakActivity(15, day2);
    expect(getStreakSummary(day2)).toEqual({
      activeToday: true,
      streakDays: 2,
      todayQuestions: 15,
    });

    expect(getStreakSummary(day5)).toEqual({
      activeToday: false,
      streakDays: 0,
      todayQuestions: 0,
    });
    recordStreakActivity(10, day5);
    expect(getStreakSummary(day5)).toEqual({
      activeToday: true,
      streakDays: 1,
      todayQuestions: 10,
    });
  });

  it('handles corrupt or blocked storage safely', () => {
    store.set(STREAK_STORAGE_KEY, '{bad-json');
    expect(getStreakSummary(new Date(2026, 11, 18))).toEqual({
      activeToday: false,
      streakDays: 0,
      todayQuestions: 0,
    });

    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => recordStreakActivity(5)).not.toThrow();
    expect(getStreakSummary().streakDays).toBe(0);
  });
});

import type { QuizQuestionRecord } from '@operon/quiz-core';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildPlayQueryParams,
  buildPlaySession,
  buildPlaySessionStorageKey,
  clearPlaySession,
  clearQuizSessions,
  createSeededRng,
  defaultQuizCount,
  findInProgressSession,
  formatElapsedTimer,
  isDisplayedAnswerCorrect,
  isDisplayedOptionCorrect,
  loadPlaySession,
  parsePlaySessionOptions,
  savePlaySession,
  toOriginalIndices,
} from '../utils/session';

function makeQuestions(n: number): QuizQuestionRecord[] {
  return Array.from({ length: n }, (_, idx) => ({
    correctIndices: [0],
    durationSeconds: 45,
    explanation: `Exp ${idx}`,
    id: `q-${idx}`,
    mediaContent: '',
    mediaType: 'none',
    options: [`OptA-${idx}`, `OptB-${idx}`, `OptC-${idx}`, `OptD-${idx}`],
    orderNo: idx,
    points: 1,
    question: `Question ${idx}`,
    questionType: 'single',
    quizId: 'quiz-1',
    wrongCount: 0,
  }));
}

function makeSeededRng(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return s / 4_294_967_296;
  };
}

describe('quiz random session helper', () => {
  it('picks exact 20 / 30 / 40 unique questions from a 100-question pool', () => {
    const pool = makeQuestions(100);
    for (const count of [20, 30, 40]) {
      const session = buildPlaySession(
        pool,
        { count, shuffle: true },
        makeSeededRng(count),
      );
      expect(session).toHaveLength(count);
      const uniqueIds = new Set(session.map((item) => item.question.id));
      expect(uniqueIds.size).toBe(count);
      expect(session.map((item) => item.question.id)).not.toEqual(
        pool.slice(0, count).map((q) => q.id),
      );
    }
  });

  it('shuffles optionOrder and remaps displayed indices back to original indices accurately', () => {
    const pool = makeQuestions(5);
    const session = buildPlaySession(
      pool,
      { shuffle: true },
      makeSeededRng(99),
    );
    for (const item of session) {
      expect([...item.optionOrder].toSorted((a, b) => a - b)).toEqual([
        0, 1, 2, 3,
      ]);
      const displayCorrectIdx = item.optionOrder.indexOf(0);
      expect(isDisplayedOptionCorrect(item, displayCorrectIdx)).toBe(true);
      expect(isDisplayedAnswerCorrect(item, [displayCorrectIdx])).toBe(true);
      expect(toOriginalIndices([displayCorrectIdx], item.optionOrder)).toEqual([
        0,
      ]);

      const wrongDisplayIdx = item.optionOrder.indexOf(1);
      expect(isDisplayedOptionCorrect(item, wrongDisplayIdx)).toBe(false);
      expect(isDisplayedAnswerCorrect(item, [wrongDisplayIdx])).toBe(false);
    }
  });

  it('preserves original order when shuffle is false and parses route query safely', () => {
    const pool = makeQuestions(10);
    const session = buildPlaySession(pool, { shuffle: false });
    expect(session.map((s) => s.question.id)).toEqual(pool.map((q) => q.id));
    expect(session[0]?.optionOrder).toEqual([0, 1, 2, 3]);

    expect(parsePlaySessionOptions({ count: '30', shuffle: '1' })).toEqual({
      count: 30,
      examMode: undefined,
      limitMinutes: undefined,
      seed: undefined,
      shuffle: true,
      shuffleOptions: true,
      shuffleQuestions: true,
      source: undefined,
    });
    expect(parsePlaySessionOptions({ count: 'invalid' })).toEqual({
      count: undefined,
      examMode: undefined,
      limitMinutes: undefined,
      seed: undefined,
      shuffle: false,
      shuffleOptions: false,
      shuffleQuestions: false,
      source: undefined,
    });
    const customQuery = buildPlayQueryParams({
      count: 15,
      examMode: true,
      limitMinutes: 20,
      seed: '101',
      shuffleOptions: false,
      shuffleQuestions: true,
      source: 'unseen',
    });
    expect(parsePlaySessionOptions(customQuery)).toMatchObject({
      count: 15,
      examMode: true,
      limitMinutes: 20,
      seed: '101',
      shuffleOptions: false,
      shuffleQuestions: true,
      source: 'unseen',
    });
    // Seeded sessions produce identical papers and independent option shuffling
    const s1 = buildPlaySession(pool, {
      seed: '101',
      shuffleOptions: false,
      shuffleQuestions: true,
    });
    const s2 = buildPlaySession(pool, {
      seed: '101',
      shuffleOptions: false,
      shuffleQuestions: true,
    });
    expect(s1.map((i) => i.question.id)).toEqual(s2.map((i) => i.question.id));
    expect(s1[0]?.optionOrder).toEqual([0, 1, 2, 3]);
    expect(createSeededRng('abc')()).toBe(createSeededRng('abc')());
    expect(defaultQuizCount(100)).toBe(20);
    expect(defaultQuizCount(35)).toBe(0);
    expect(formatElapsedTimer(0)).toBe('00:00');
    expect(formatElapsedTimer(65_000)).toBe('01:05');
    expect(formatElapsedTimer(3_723_000)).toBe('1:02:03');
  });
});

describe('play session persistence across reload', () => {
  let storage: Map<string, string>;

  beforeEach(() => {
    storage = new Map();
    vi.stubGlobal('localStorage', {
      clear: () => storage.clear(),
      getItem: (key: string) => storage.get(key) ?? null,
      key: (idx: number) => [...storage.keys()][idx] ?? null,
      get length() {
        return storage.size;
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
      setItem: (key: string, value: string) => {
        storage.set(key, String(value));
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves and restores exact shuffled items, optionOrder, progress, and clears cleanly', () => {
    const pool = makeQuestions(10);
    const items = buildPlaySession(
      pool,
      { count: 5, shuffle: true },
      makeSeededRng(7),
    );
    const key = buildPlaySessionStorageKey('quiz-1', 'solo', {
      count: 5,
      shuffle: true,
    });
    const firstId = items[0]?.question.id ?? '';
    expect(firstId).not.toBe('');

    savePlaySession(
      key,
      {
        checkedMap: { [firstId]: true },
        currentIndex: 2,
        elapsedMs: 12_345,
        flaggedMap: { [firstId]: true },
        items,
        responseMsMap: { [firstId]: 1500 },
        selectedMap: { [firstId]: [1] },
        totalAvailable: 10,
      },
      1_000_000,
    );

    const restored = loadPlaySession(key, pool, 1_010_000);
    expect(restored).not.toBeNull();
    expect(restored?.currentIndex).toBe(2);
    expect(restored?.elapsedMs).toBe(12_345);
    expect(restored?.flaggedMap).toEqual({ [firstId]: true });
    expect(restored?.totalAvailable).toBe(10);
    expect(restored?.selectedMap).toEqual({ [firstId]: [1] });
    expect(restored?.checkedMap).toEqual({ [firstId]: true });
    expect(restored?.items.map((i) => i.question.id)).toEqual(
      items.map((i) => i.question.id),
    );
    expect(restored?.items.map((i) => i.optionOrder)).toEqual(
      items.map((i) => i.optionOrder),
    );

    clearPlaySession(key);
    expect(loadPlaySession(key, pool, 1_010_000)).toBeNull();
  });

  it('discards expired or mismatched sessions safely', () => {
    const pool = makeQuestions(4);
    const items = buildPlaySession(pool, { shuffle: false });
    const key = buildPlaySessionStorageKey('quiz-1', 'solo', {
      shuffle: false,
    });

    savePlaySession(
      key,
      {
        checkedMap: {},
        currentIndex: 1,
        elapsedMs: 500,
        items,
        responseMsMap: {},
        selectedMap: {},
        totalAvailable: 4,
      },
      1000,
    );

    // Expired (> 24h)
    expect(loadPlaySession(key, pool, 1000 + 25 * 60 * 60 * 1000)).toBeNull();

    // Option length changed on live quiz
    savePlaySession(
      key,
      {
        checkedMap: {},
        currentIndex: 1,
        elapsedMs: 500,
        items,
        responseMsMap: {},
        selectedMap: {},
        totalAvailable: 4,
      },
      1000,
    );
    const mutatedPool = pool.map((q, i) =>
      i === 0 ? { ...q, options: ['Only 1', 'Only 2'] } : q,
    );
    expect(loadPlaySession(key, mutatedPool, 2000)).toBeNull();
  });

  it('finds the freshest in-progress session for a quiz and clears all sessions', () => {
    const pool = makeQuestions(6);
    const items = buildPlaySession(pool, { count: 4, shuffle: true });
    const k1 = buildPlaySessionStorageKey('quiz-9', 'solo', {
      count: 4,
      shuffle: true,
    });
    const k2 = buildPlaySessionStorageKey('quiz-9', 'review_mistakes', {
      shuffle: false,
    });
    savePlaySession(
      k1,
      {
        checkedMap: {},
        currentIndex: 1,
        elapsedMs: 1000,
        items,
        responseMsMap: {},
        selectedMap: {},
        totalAvailable: 6,
      },
      1000,
    );
    savePlaySession(
      k2,
      {
        checkedMap: {},
        currentIndex: 2,
        elapsedMs: 2000,
        items: items.slice(0, 3),
        responseMsMap: {},
        selectedMap: {},
        totalAvailable: 3,
      },
      5000,
    );

    const found = findInProgressSession('quiz-9', 6000);
    expect(found).toMatchObject({
      currentIndex: 2,
      mode: 'review_mistakes',
      shuffle: false,
      total: 3,
    });

    clearQuizSessions('quiz-9');
    expect(findInProgressSession('quiz-9', 6000)).toBeNull();
  });
});

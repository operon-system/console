import type { QuizQuestionRecord } from '@operon/quiz-core';

import { describe, expect, it } from 'vitest';

import {
  buildPlaySession,
  defaultQuizCount,
  isDisplayedAnswerCorrect,
  isDisplayedOptionCorrect,
  parsePlaySessionOptions,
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
      shuffle: true,
    });
    expect(parsePlaySessionOptions({ count: 'invalid' })).toEqual({
      count: undefined,
      shuffle: false,
    });
    expect(defaultQuizCount(100)).toBe(20);
    expect(defaultQuizCount(35)).toBe(0);
  });
});

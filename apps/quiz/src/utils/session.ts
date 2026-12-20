import type { QuizQuestionRecord } from '@operon/quiz-core';

import { isAnswerCorrect } from '@operon/quiz-core';

export interface PlayQuestionItem {
  /** Maps displayed option index -> original index in question.options */
  optionOrder: number[];
  question: QuizQuestionRecord;
}

export interface PlaySessionOptions {
  count?: number;
  shuffle?: boolean;
}

export const QUICK_SESSION_COUNTS = [20, 30, 40] as const;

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

/** Builds a solo or subset play session, optionally shuffling questions and options. */
export function buildPlaySession(
  questions: readonly QuizQuestionRecord[],
  options: PlaySessionOptions = {},
  rng: () => number = Math.random,
): PlayQuestionItem[] {
  const shouldShuffle = Boolean(options.shuffle);
  const ordered = shouldShuffle ? shuffleArray(questions, rng) : [...questions];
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
      optionOrder: shouldShuffle ? shuffleArray(baseOrder, rng) : baseOrder,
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

/** Parses `count` and `shuffle` URL query params safely. */
export function parsePlaySessionOptions(
  query: Record<string, unknown>,
): PlaySessionOptions {
  const rawCount =
    typeof query.count === 'string'
      ? Number.parseInt(query.count, 10)
      : Number.NaN;
  const count =
    Number.isInteger(rawCount) && rawCount > 0 ? rawCount : undefined;
  const shuffleFlag =
    query.shuffle === '1' || query.shuffle === 'true' || count !== undefined;
  return { count, shuffle: shuffleFlag };
}

/** Returns the default selected count for a quiz card (20 for large pools, 0 = all otherwise). */
export function defaultQuizCount(totalQuestions: number): number {
  return totalQuestions >= 60 ? 20 : 0;
}

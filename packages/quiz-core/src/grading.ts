import type { QuizQuestionRecord } from './types.ts';

export interface NextReviewState {
  lastReviewedAt: string;
  nextReviewAt: null | string;
  wrongCount: number;
}

const MS_PER_DAY = 86_400_000;

function shiftIsoDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * MS_PER_DAY).toISOString();
}

/** Computes the next spaced-review schedule matching quiz-repo rules. */
export function computeNextReview(
  wrongCount: number,
  isCorrect: boolean,
  reviewedAt: string,
): NextReviewState {
  if (isCorrect) {
    return {
      lastReviewedAt: reviewedAt,
      nextReviewAt: wrongCount <= 1 ? null : shiftIsoDays(reviewedAt, 3),
      wrongCount: Math.max(0, wrongCount - 1),
    };
  }
  return {
    lastReviewedAt: reviewedAt,
    nextReviewAt: shiftIsoDays(reviewedAt, 1),
    wrongCount: wrongCount + 1,
  };
}

export function isAnswerCorrect(
  question: Pick<QuizQuestionRecord, 'correctIndices' | 'questionType'>,
  selected: number[],
): boolean {
  const picked = [...new Set(selected)].toSorted((a, b) => a - b);
  if (question.questionType === 'survey') return picked.length > 0;
  const expected = [...new Set(question.correctIndices)].toSorted(
    (a, b) => a - b,
  );
  return (
    expected.length > 0 &&
    expected.length === picked.length &&
    expected.every((val, idx) => val === picked[idx])
  );
}

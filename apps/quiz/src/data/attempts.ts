import type {
  QuizAttemptRecord,
  QuizAttemptResultRecord,
  QuizQuestionRecord,
  QuizResponseDetailRecord,
  QuizResponseInput,
  SubmitQuizAttemptRequest,
} from '@operon/quiz-core';

import type { QuizDatabase, QuizResponseRow } from '../db';

import { computeNextReview, isAnswerCorrect } from '@operon/quiz-core';

import { classifyStorageError, notifyQuizChanged, quizDb } from '../db';

function nowIso(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  return `${prefix}_${hex}`;
}

export interface CrossDeckSubmitSummary {
  accuracyPct: number;
  correctCount: number;
  maxScore: number;
  score: number;
  totalQuestions: number;
}

interface GradedAnswer {
  detail: QuizResponseDetailRecord;
  isCorrect: boolean;
  pointsEarned: number;
  responseRow: QuizResponseRow;
  updatedQuestion: QuizQuestionRecord;
}

/** Pure grading + SM-2 update helper shared by single-quiz and cross-deck submission. */
function gradeAnswer(
  q: QuizQuestionRecord,
  ans: QuizResponseInput,
  attemptId: string,
  timestamp: string,
): GradedAnswer {
  const selected = [
    ...new Set(
      ans.selectedIndices.filter((idx) => idx >= 0 && idx < q.options.length),
    ),
  ].toSorted((a, b) => a - b);
  const isCorrect = isAnswerCorrect(q, selected);
  const pointsEarned = isCorrect ? q.points : 0;
  const responseMs = Math.max(0, ans.responseMs ?? 0);
  const review = computeNextReview(q.wrongCount, isCorrect, timestamp);
  return {
    detail: {
      correctIndices: q.correctIndices,
      explanation: q.explanation,
      isCorrect,
      level: q.level,
      maxPoints: q.points,
      mediaContent: q.mediaContent,
      mediaType: q.mediaType,
      options: q.options,
      pointsEarned,
      question: q.question,
      questionId: q.id,
      responseMs,
      selectedIndices: selected,
      topic: q.topic,
      trace: q.trace,
    },
    isCorrect,
    pointsEarned,
    responseRow: {
      attemptId,
      id: newId('qr'),
      isCorrect,
      questionId: q.id,
      quizId: q.quizId,
      responseMs,
      selectedIndices: selected,
    },
    updatedQuestion: { ...q, ...review },
  };
}

export async function getAnsweredQuestionIds(
  quizId: string,
  db: QuizDatabase = quizDb,
): Promise<Set<string>> {
  const rows = await db.responses.where('quizId').equals(quizId).toArray();
  return new Set(rows.map((r) => r.questionId));
}

export async function listMistakes(
  quizId: string,
  db: QuizDatabase = quizDb,
): Promise<QuizQuestionRecord[]> {
  const rows = await db.questions.where('quizId').equals(quizId).toArray();
  return rows
    .filter((q) => q.wrongCount > 0)
    .toSorted((a, b) => b.wrongCount - a.wrongCount || a.orderNo - b.orderNo);
}

/** Returns all questions scheduled for SM-2 review at or before `asOfIso`, oldest due first. */
export async function listDueQuestions(
  asOfIso = nowIso(),
  db: QuizDatabase = quizDb,
): Promise<QuizQuestionRecord[]> {
  const rows = await db.questions.toArray();
  return rows
    .filter((q) => Boolean(q.nextReviewAt && q.nextReviewAt <= asOfIso))
    .toSorted(
      (a, b) =>
        (a.nextReviewAt ?? '').localeCompare(b.nextReviewAt ?? '') ||
        b.wrongCount - a.wrongCount,
    );
}

/**
 * Submits answers spanning multiple decks (due-today or bookmarked sessions)
 * atomically, updating SM-2 scheduling and recording per-quiz attempts.
 */
export async function submitCrossDeckAttempt(
  mode: 'bookmarked' | 'due',
  durationMs: number,
  answers: QuizResponseInput[],
  db: QuizDatabase = quizDb,
): Promise<CrossDeckSubmitSummary> {
  if (answers.length === 0) {
    throw new Error('Submit at least one response.');
  }
  const deduped = new Map<string, QuizResponseInput>();
  for (const ans of answers) {
    deduped.set(ans.questionId, ans);
  }
  const qIds = [...deduped.keys()];
  let summary: CrossDeckSubmitSummary;
  const touchedQuizIds = new Set<string>();
  try {
    summary = await db.transaction(
      'rw',
      [db.attempts, db.questions, db.responses],
      async () => {
        const fetched = await db.questions.bulkGet(qIds);
        const byQuiz = new Map<
          string,
          Array<{ ans: QuizResponseInput; q: QuizQuestionRecord }>
        >();
        for (const q of fetched) {
          if (!q) continue;
          const ans = deduped.get(q.id);
          if (!ans) continue;
          let group = byQuiz.get(q.quizId);
          if (!group) {
            group = [];
            byQuiz.set(q.quizId, group);
          }
          group.push({ ans, q });
        }

        const startedAt = nowIso();
        const completedAt = nowIso();
        const updates: QuizQuestionRecord[] = [];
        const attemptsToPut: QuizAttemptRecord[] = [];
        const responsesToPut: QuizResponseRow[] = [];
        let totalQuestions = 0;
        let correctCount = 0;
        let score = 0;
        let maxScore = 0;
        const totalDuration = Math.max(0, durationMs);
        const answeredTotal = [...byQuiz.values()].reduce(
          (acc, list) => acc + list.length,
          0,
        );

        for (const [quizId, items] of byQuiz.entries()) {
          touchedQuizIds.add(quizId);
          const attemptId = newId('qa');
          let qCorrect = 0;
          let qScore = 0;
          let qMax = 0;
          for (const { ans, q } of items) {
            const graded = gradeAnswer(q, ans, attemptId, completedAt);
            updates.push(graded.updatedQuestion);
            responsesToPut.push(graded.responseRow);
            qMax += q.points;
            if (graded.isCorrect) {
              qCorrect += 1;
              qScore += graded.pointsEarned;
            }
          }
          attemptsToPut.push({
            accuracyPct: qMax > 0 ? Math.round((qScore * 100) / qMax) : 0,
            completedAt,
            correctCount: qCorrect,
            durationMs:
              answeredTotal > 0
                ? Math.round((totalDuration * items.length) / answeredTotal)
                : 0,
            id: attemptId,
            maxScore: qMax,
            mode,
            quizId,
            score: qScore,
            startedAt,
            totalQuestions: items.length,
          });
          totalQuestions += items.length;
          correctCount += qCorrect;
          score += qScore;
          maxScore += qMax;
        }

        if (updates.length > 0) await db.questions.bulkPut(updates);
        if (attemptsToPut.length > 0) await db.attempts.bulkPut(attemptsToPut);
        if (responsesToPut.length > 0) {
          await db.responses.bulkPut(responsesToPut);
        }
        return {
          accuracyPct: maxScore > 0 ? Math.round((score * 100) / maxScore) : 0,
          correctCount,
          maxScore,
          score,
          totalQuestions,
        };
      },
    );
  } catch (error) {
    throw classifyStorageError(error);
  }
  if (touchedQuizIds.size > 0) {
    notifyQuizChanged();
  }
  return summary;
}

export async function listAttempts(
  quizId: string,
  db: QuizDatabase = quizDb,
): Promise<QuizAttemptRecord[]> {
  return (
    db.attempts
      .orderBy('completedAt')
      // oxlint-disable-next-line unicorn/no-array-reverse -- Dexie Collection.reverse() scans the index in descending order
      .reverse()
      .filter((a) => a.quizId === quizId)
      .limit(30)
      .toArray()
  );
}

/** Rebuilds a specific attempt with full question breakdown from IndexedDB. */
export async function getAttemptResult(
  quizId: string,
  attemptId: string,
  db: QuizDatabase = quizDb,
): Promise<null | QuizAttemptResultRecord> {
  const attempt = await db.attempts.get(attemptId);
  if (!attempt || attempt.quizId !== quizId) return null;
  const [questions, responseRows] = await Promise.all([
    db.questions.where('quizId').equals(quizId).toArray(),
    db.responses.where('attemptId').equals(attempt.id).toArray(),
  ]);
  const questionMap = new Map(questions.map((q) => [q.id, q]));
  const responses: QuizResponseDetailRecord[] = [];
  for (const row of responseRows) {
    const q = questionMap.get(row.questionId);
    if (!q) continue;
    responses.push({
      correctIndices: q.correctIndices,
      explanation: q.explanation,
      isCorrect: row.isCorrect,
      level: q.level,
      maxPoints: q.points,
      mediaContent: q.mediaContent,
      mediaType: q.mediaType,
      options: q.options,
      pointsEarned: row.isCorrect ? q.points : 0,
      question: q.question,
      questionId: q.id,
      responseMs: row.responseMs,
      selectedIndices: row.selectedIndices,
      topic: q.topic,
      trace: q.trace,
    });
  }
  return { attempt, responses };
}

/** Rebuilds the latest completed attempt with full question breakdown from IndexedDB. */
export async function getLatestAttemptResult(
  quizId: string,
  db: QuizDatabase = quizDb,
): Promise<null | QuizAttemptResultRecord> {
  const attempts = await listAttempts(quizId, db);
  const latest = attempts[0];
  if (!latest) return null;
  return getAttemptResult(quizId, latest.id, db);
}

export async function submitAttempt(
  quizId: string,
  request: SubmitQuizAttemptRequest,
  db: QuizDatabase = quizDb,
): Promise<QuizAttemptResultRecord> {
  if (request.answers.length === 0) {
    throw new Error('Submit at least one response.');
  }

  const dedupedAnswers = new Map<string, QuizResponseInput>();
  for (const ans of request.answers) {
    dedupedAnswers.set(ans.questionId, ans);
  }

  let result: QuizAttemptResultRecord;
  try {
    result = await db.transaction(
      'rw',
      [db.quizzes, db.attempts, db.questions, db.responses],
      async () => {
        const quiz = await db.quizzes.get(quizId);
        if (!quiz) throw new Error('Quiz not found.');
        const questions = await db.questions
          .where('quizId')
          .equals(quizId)
          .toArray();
        const questionMap = new Map(questions.map((q) => [q.id, q]));
        const attemptId = newId('qa');
        const mode =
          request.mode?.trim().toLowerCase() === 'review_mistakes'
            ? 'review_mistakes'
            : 'solo';
        const startedAt = nowIso();
        const completedAt = nowIso();
        const durationMs = Math.max(0, request.durationMs ?? 0);

        let totalQuestions = 0;
        let correctCount = 0;
        let score = 0;
        let maxScore = 0;
        const responses: QuizResponseDetailRecord[] = [];
        const responseRows: QuizResponseRow[] = [];
        const updates: QuizQuestionRecord[] = [];

        for (const ans of dedupedAnswers.values()) {
          const q = questionMap.get(ans.questionId);
          if (!q) continue;
          totalQuestions += 1;
          maxScore += q.points;
          const graded = gradeAnswer(q, ans, attemptId, completedAt);
          if (graded.isCorrect) {
            correctCount += 1;
            score += graded.pointsEarned;
          }
          updates.push(graded.updatedQuestion);
          responseRows.push(graded.responseRow);
          responses.push(graded.detail);
        }

        const attempt: QuizAttemptRecord = {
          accuracyPct: maxScore > 0 ? Math.round((score * 100) / maxScore) : 0,
          completedAt,
          correctCount,
          durationMs,
          id: attemptId,
          maxScore,
          mode,
          quizId,
          score,
          startedAt,
          totalQuestions,
        };

        await db.attempts.put(attempt);
        await db.questions.bulkPut(updates);
        await db.responses.bulkPut(responseRows);
        return { attempt, responses };
      },
    );
  } catch (error) {
    throw classifyStorageError(error);
  }

  notifyQuizChanged(quizId);
  return result;
}

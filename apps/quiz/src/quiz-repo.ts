import type { Table } from 'dexie';

import type {
  CreateQuizRequest,
  ImportQuizRequest,
  QuizAttemptRecord,
  QuizAttemptResultRecord,
  QuizDetailRecord,
  QuizQuestionRecord,
  QuizResponseDetailRecord,
  QuizResponseInput,
  QuizSummaryRecord,
  SubmitQuizAttemptRequest,
  UpsertQuizQuestionInput,
} from '@operon/quiz-core';

import type { QuizDatabase, QuizResponseRow, QuizRow } from './db';

import {
  computeNextReview,
  isAnswerCorrect,
  normalizeDifficulty,
  parseQuizCsvQuestions,
  parseQuizJsonQuestions,
  sanitizeQuestion,
} from '@operon/quiz-core';

import { pruneBookmarksInTx } from './data/bookmarks';
import { classifyStorageError, notifyQuizChanged, quizDb } from './db';
import { clearQuizSessions } from './utils/session';

export const DUE_DECK_ID = '__due__';
export const BOOKMARKED_DECK_ID = '__bookmarked__';

export {
  exportAllQuizData,
  importAllQuizData,
  type QuizBackupPayload,
} from './data/backup';
export {
  BOOKMARKS_META_KEY,
  listBookmarkedQuestions,
  loadBookmarkedQuestionIds,
  toggleQuestionBookmark,
} from './data/bookmarks';
export {
  type HubPackInput,
  type HubPackSummary,
  installPack,
  listInstalledPacks,
} from './data/pack-installer';
export { type QuizChangeEvent, subscribeQuizChanges } from './db';

function nowIso(): string {
  return new Date().toISOString();
}

function simpleUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function newId(prefix: string): string {
  return `${prefix}_${simpleUuid()}`;
}

function byQuestionOrder(a: QuizQuestionRecord, b: QuizQuestionRecord): number {
  return a.orderNo - b.orderNo;
}

function normalizeTags(tags?: string[]): string[] {
  return tags?.map((t) => t.trim().toLowerCase()).filter(Boolean) ?? [];
}

function parseImportedQuestions(
  content: string,
  format: string,
): { format: 'csv' | 'json'; rawQuestions: UpsertQuizQuestionInput[] } {
  const normalized = format.trim().toLowerCase();
  let rawQuestions: UpsertQuizQuestionInput[];
  if (normalized === 'csv') {
    rawQuestions = parseQuizCsvQuestions(content);
  } else if (normalized === 'json') {
    rawQuestions = parseQuizJsonQuestions(content);
  } else {
    throw new Error("Unsupported import format. Use 'csv' or 'json'.");
  }
  if (rawQuestions.length === 0) {
    throw new Error('Imported payload produced zero questions.');
  }
  return { format: normalized, rawQuestions };
}

async function toDetail(
  quiz: QuizRow,
  questions: Table<QuizQuestionRecord, string>,
): Promise<QuizDetailRecord> {
  const rows = await questions.where('quizId').equals(quiz.id).toArray();
  return { ...quiz, questions: rows.toSorted(byQuestionOrder) };
}

export async function listQuizzes(
  search?: string,
  db: QuizDatabase = quizDb,
): Promise<QuizSummaryRecord[]> {
  const [quizzes, questions, attempts] = await Promise.all([
    db.quizzes.toArray(),
    db.questions.toArray(),
    db.attempts.toArray(),
  ]);
  const needle = search?.trim().toLowerCase() ?? '';

  // Single O(Q + N + A) grouping pass instead of nested filter/sort per quiz.
  const now = nowIso();
  const questionStats = new Map<
    string,
    { count: number; due: number; mistakes: number }
  >();
  for (const q of questions) {
    let entry = questionStats.get(q.quizId);
    if (!entry) {
      entry = { count: 0, due: 0, mistakes: 0 };
      questionStats.set(q.quizId, entry);
    }
    entry.count += 1;
    if (q.wrongCount > 0) entry.mistakes += 1;
    if (q.nextReviewAt && q.nextReviewAt <= now) entry.due += 1;
  }

  const attemptStats = new Map<
    string,
    { count: number; latest: QuizAttemptRecord }
  >();
  for (const a of attempts) {
    const entry = attemptStats.get(a.quizId);
    if (entry) {
      entry.count += 1;
      if (a.completedAt.localeCompare(entry.latest.completedAt) > 0) {
        entry.latest = a;
      }
    } else {
      attemptStats.set(a.quizId, { count: 1, latest: a });
    }
  }

  const summaries: QuizSummaryRecord[] = [];
  for (const quiz of quizzes) {
    if (
      needle &&
      !quiz.title.toLowerCase().includes(needle) &&
      !quiz.description.toLowerCase().includes(needle) &&
      !quiz.category.toLowerCase().includes(needle) &&
      !(quiz.tags ?? []).some((tag) => tag.toLowerCase().includes(needle))
    ) {
      continue;
    }
    const qStat = questionStats.get(quiz.id);
    const aStat = attemptStats.get(quiz.id);
    const last = aStat?.latest;
    summaries.push({
      attemptCount: aStat?.count ?? 0,
      category: quiz.category,
      createdAt: quiz.createdAt,
      description: quiz.description,
      difficulty: quiz.difficulty,
      dueCount: qStat?.due ?? 0,
      id: quiz.id,
      lastScorePct:
        last && last.maxScore > 0
          ? Math.round((last.score * 100) / last.maxScore)
          : null,
      logo: quiz.logo ?? '',
      mistakesCount: qStat?.mistakes ?? 0,
      questionCount: qStat?.count ?? 0,
      source: quiz.source,
      tags: quiz.tags ?? [],
      title: quiz.title,
      updatedAt: quiz.updatedAt,
    });
  }

  return summaries.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getQuiz(
  id: string,
  db: QuizDatabase = quizDb,
): Promise<null | QuizDetailRecord> {
  const quiz = await db.quizzes.get(id);
  if (!quiz) return null;
  return toDetail(quiz, db.questions);
}

export async function createQuiz(
  request: CreateQuizRequest,
  db: QuizDatabase = quizDb,
): Promise<QuizDetailRecord> {
  const title = request.title.trim();
  if (!title) {
    throw new Error('Quiz title cannot be empty. Enter a title for the quiz.');
  }
  if (request.questions.length === 0) {
    throw new Error('A quiz must contain at least one question.');
  }
  const id = request.id?.trim() || newId('quiz');
  const timestamp = nowIso();
  const quiz: QuizRow = {
    category: request.category?.trim() || 'general',
    createdAt: timestamp,
    description: request.description?.trim() ?? '',
    difficulty: normalizeDifficulty(request.difficulty),
    id,
    logo: request.logo?.trim() ?? '',
    source: request.source?.trim() || 'manual',
    tags: normalizeTags(request.tags),
    title,
    updatedAt: timestamp,
  };
  const questions: QuizQuestionRecord[] = request.questions.map((raw, idx) => {
    const q = sanitizeQuestion(raw);
    return {
      ...q,
      id: newId('qq'),
      lastReviewedAt: null,
      nextReviewAt: null,
      orderNo: idx,
      quizId: id,
      wrongCount: 0,
    };
  });

  try {
    await db.transaction('rw', [db.quizzes, db.questions], async () => {
      await db.quizzes.put(quiz);
      await db.questions.bulkPut(questions);
    });
  } catch (error) {
    throw classifyStorageError(error);
  }
  notifyQuizChanged(id);
  return { ...quiz, questions };
}

export interface UpdateQuizInput extends Omit<CreateQuizRequest, 'questions'> {
  questions: (CreateQuizRequest['questions'][number] & { id?: string })[];
}

export async function updateQuiz(
  id: string,
  request: UpdateQuizInput,
  db: QuizDatabase = quizDb,
): Promise<QuizDetailRecord> {
  const title = request.title.trim();
  if (!title) {
    throw new Error('Quiz title cannot be empty. Enter a title for the quiz.');
  }
  if (request.questions.length === 0) {
    throw new Error('A quiz must contain at least one question.');
  }

  let result: QuizDetailRecord;
  try {
    result = await db.transaction(
      'rw',
      [db.quizzes, db.questions, db.meta],
      async () => {
        const existing = await db.quizzes.get(id);
        if (!existing) throw new Error('Quiz not found.');
        const existingQuestions = await db.questions
          .where('quizId')
          .equals(id)
          .toArray();
        const byId = new Map(existingQuestions.map((q) => [q.id, q]));
        const byText = new Map(
          existingQuestions.map((q) => [q.question.trim().toLowerCase(), q]),
        );
        const keptIds = new Set<string>();
        const timestamp = nowIso();
        const quiz: QuizRow = {
          ...existing,
          category: request.category?.trim() || 'general',
          description: request.description?.trim() ?? '',
          difficulty: normalizeDifficulty(request.difficulty),
          logo:
            request.logo === undefined
              ? (existing.logo ?? '')
              : request.logo.trim(),
          source:
            request.source === undefined
              ? existing.source
              : request.source.trim() || existing.source,
          tags:
            request.tags === undefined
              ? (existing.tags ?? [])
              : normalizeTags(request.tags),
          title,
          updatedAt: timestamp,
        };
        const questions: QuizQuestionRecord[] = request.questions.map(
          (raw, idx) => {
            const q = sanitizeQuestion(raw);
            const match =
              (raw.id ? byId.get(raw.id) : undefined) ??
              byText.get(q.question.trim().toLowerCase());
            const preserve =
              match && !keptIds.has(match.id) ? match : undefined;
            const finalId = preserve?.id ?? newId('qq');
            keptIds.add(finalId);
            return {
              ...q,
              id: finalId,
              lastReviewedAt: preserve?.lastReviewedAt ?? null,
              nextReviewAt: preserve?.nextReviewAt ?? null,
              orderNo: idx,
              quizId: id,
              wrongCount: preserve?.wrongCount ?? 0,
            };
          },
        );
        const staleIds = existingQuestions
          .map((q) => q.id)
          .filter((qid) => !keptIds.has(qid));

        await db.quizzes.put(quiz);
        if (staleIds.length > 0) {
          await pruneBookmarksInTx(staleIds, db);
          await db.questions.bulkDelete(staleIds);
        }
        await db.questions.bulkPut(questions);
        return { ...quiz, questions };
      },
    );
  } catch (error) {
    throw classifyStorageError(error);
  }

  notifyQuizChanged(id);
  return result;
}

export interface AppendQuizResult {
  addedCount: number;
  quiz: QuizDetailRecord;
  skippedCount: number;
}

/** Appends CSV or JSON questions into an existing quiz, skipping exact text duplicates. */
export async function appendQuizQuestions(
  quizId: string,
  payload: { content: string; format: string },
  db: QuizDatabase = quizDb,
): Promise<AppendQuizResult> {
  const { rawQuestions } = parseImportedQuestions(
    payload.content,
    payload.format,
  );

  let outcome: AppendQuizResult;
  try {
    outcome = await db.transaction(
      'rw',
      [db.quizzes, db.questions],
      async () => {
        const existingQuiz = await db.quizzes.get(quizId);
        if (!existingQuiz) throw new Error('Quiz not found.');
        const rawExisting = await db.questions
          .where('quizId')
          .equals(quizId)
          .toArray();
        const existingQuestions = rawExisting.toSorted(byQuestionOrder);

        const seen = new Set(
          existingQuestions.map((q) => q.question.trim().toLowerCase()),
        );
        const toInsert: QuizQuestionRecord[] = [];
        let skippedCount = 0;
        let maxOrderNo = -1;
        for (const q of existingQuestions) {
          if (q.orderNo > maxOrderNo) maxOrderNo = q.orderNo;
        }
        let orderNo = maxOrderNo + 1;
        for (const raw of rawQuestions) {
          const q = sanitizeQuestion(raw);
          const key = q.question.trim().toLowerCase();
          if (seen.has(key)) {
            skippedCount += 1;
            continue;
          }
          seen.add(key);
          toInsert.push({
            ...q,
            id: newId('qq'),
            lastReviewedAt: null,
            nextReviewAt: null,
            orderNo,
            quizId,
            wrongCount: 0,
          });
          orderNo += 1;
        }

        let updatedQuiz = existingQuiz;
        if (toInsert.length > 0) {
          const updatedAt = nowIso();
          await db.questions.bulkPut(toInsert);
          await db.quizzes.update(quizId, { updatedAt });
          updatedQuiz = { ...existingQuiz, updatedAt };
        }
        return {
          addedCount: toInsert.length,
          quiz: {
            ...updatedQuiz,
            questions: [...existingQuestions, ...toInsert],
          },
          skippedCount,
        };
      },
    );
  } catch (error) {
    throw classifyStorageError(error);
  }

  if (outcome.addedCount > 0) {
    notifyQuizChanged(quizId);
  }
  return outcome;
}

export async function getAnsweredQuestionIds(
  quizId: string,
  db: QuizDatabase = quizDb,
): Promise<Set<string>> {
  const rows = await db.responses.where('quizId').equals(quizId).toArray();
  return new Set(rows.map((r) => r.questionId));
}

export async function importQuiz(
  request: ImportQuizRequest,
  db: QuizDatabase = quizDb,
): Promise<QuizDetailRecord> {
  const { format, rawQuestions } = parseImportedQuestions(
    request.content,
    request.format,
  );
  return createQuiz(
    {
      category: request.category,
      description: request.description,
      difficulty: request.difficulty,
      questions: rawQuestions,
      source: format,
      tags: request.tags,
      title: request.title,
    },
    db,
  );
}

export async function deleteQuiz(
  id: string,
  db: QuizDatabase = quizDb,
): Promise<void> {
  try {
    await db.transaction(
      'rw',
      [db.quizzes, db.questions, db.attempts, db.responses, db.packs, db.meta],
      async () => {
        const existing = await db.quizzes.get(id);
        if (!existing) throw new Error('Quiz not found.');
        const qRows = await db.questions.where('quizId').equals(id).toArray();
        await pruneBookmarksInTx(
          qRows.map((q) => q.id),
          db,
        );
        await db.questions.where('quizId').equals(id).delete();
        await db.attempts.where('quizId').equals(id).delete();
        await db.responses.where('quizId').equals(id).delete();
        await db.packs.where('quizId').equals(id).delete();
        await db.quizzes.delete(id);
      },
    );
  } catch (error) {
    throw classifyStorageError(error);
  }
  clearQuizSessions(id);
  notifyQuizChanged(id);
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

export interface CrossDeckSubmitSummary {
  accuracyPct: number;
  correctCount: number;
  maxScore: number;
  score: number;
  totalQuestions: number;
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
            const selected = [
              ...new Set(
                ans.selectedIndices.filter(
                  (idx) => idx >= 0 && idx < q.options.length,
                ),
              ),
            ].toSorted((a, b) => a - b);
            const isCorrect = isAnswerCorrect(q, selected);
            const review = computeNextReview(q.wrongCount, isCorrect, nowIso());
            const responseMs = Math.max(0, ans.responseMs ?? 0);
            updates.push({ ...q, ...review });
            responsesToPut.push({
              attemptId,
              id: newId('qr'),
              isCorrect,
              questionId: q.id,
              quizId,
              responseMs,
              selectedIndices: selected,
            });
            qMax += q.points;
            if (isCorrect) {
              qCorrect += 1;
              qScore += q.points;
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

/** Rebuilds the latest completed attempt with full question breakdown from IndexedDB. */
export async function getLatestAttemptResult(
  quizId: string,
  db: QuizDatabase = quizDb,
): Promise<null | QuizAttemptResultRecord> {
  const attempts = await listAttempts(quizId, db);
  const latest = attempts[0];
  if (!latest) return null;
  const [questions, responseRows] = await Promise.all([
    db.questions.where('quizId').equals(quizId).toArray(),
    db.responses.where('attemptId').equals(latest.id).toArray(),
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
      options: q.options,
      pointsEarned: row.isCorrect ? q.points : 0,
      question: q.question,
      questionId: q.id,
      responseMs: row.responseMs,
      selectedIndices: row.selectedIndices,
      topic: q.topic,
    });
  }
  return { attempt: latest, responses };
}

export async function submitAttempt(
  quizId: string,
  request: SubmitQuizAttemptRequest,
  db: QuizDatabase = quizDb,
): Promise<QuizAttemptResultRecord> {
  if (request.answers.length === 0) {
    throw new Error('Submit at least one response.');
  }

  // Deduplicate by questionId (keeping last submission) to prevent double-scoring and duplicate keys.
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

          const selected = [
            ...new Set(
              ans.selectedIndices.filter(
                (idx) => idx >= 0 && idx < q.options.length,
              ),
            ),
          ].toSorted((a, b) => a - b);
          const isCorrect = isAnswerCorrect(q, selected);
          const pointsEarned = isCorrect ? q.points : 0;
          const responseMs = Math.max(0, ans.responseMs ?? 0);
          const review = computeNextReview(q.wrongCount, isCorrect, nowIso());

          if (isCorrect) {
            correctCount += 1;
            score += q.points;
          }
          updates.push({ ...q, ...review });
          responseRows.push({
            attemptId,
            id: newId('qr'),
            isCorrect,
            questionId: q.id,
            quizId,
            responseMs,
            selectedIndices: selected,
          });
          responses.push({
            correctIndices: q.correctIndices,
            explanation: q.explanation,
            isCorrect,
            level: q.level,
            maxPoints: q.points,
            options: q.options,
            pointsEarned,
            question: q.question,
            questionId: q.id,
            responseMs,
            selectedIndices: selected,
            topic: q.topic,
          });
        }

        const attempt: QuizAttemptRecord = {
          accuracyPct: maxScore > 0 ? Math.round((score * 100) / maxScore) : 0,
          completedAt: nowIso(),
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

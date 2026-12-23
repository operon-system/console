import type { Table } from 'dexie';

import type {
  CreateQuizRequest,
  ImportQuizRequest,
  QuizAttemptRecord,
  QuizDetailRecord,
  QuizQuestionRecord,
  QuizSummaryRecord,
  UpsertQuizQuestionInput,
} from '@operon/quiz-core';

import type { QuizDatabase, QuizRow } from './db';

import {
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
  type CrossDeckSubmitSummary,
  getAnsweredQuestionIds,
  getLatestAttemptResult,
  listAttempts,
  listDueQuestions,
  listMistakes,
  submitAttempt,
  submitCrossDeckAttempt,
} from './data/attempts';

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

        const changedQuestions = questions.filter((next) => {
          const prev = byId.get(next.id);
          if (!prev) return true;
          return (
            prev.orderNo !== next.orderNo ||
            prev.question !== next.question ||
            prev.questionType !== next.questionType ||
            prev.explanation !== next.explanation ||
            prev.mediaContent !== next.mediaContent ||
            prev.mediaType !== next.mediaType ||
            prev.points !== next.points ||
            prev.hint !== next.hint ||
            prev.analogy !== next.analogy ||
            prev.level !== next.level ||
            prev.topic !== next.topic ||
            prev.durationSeconds !== next.durationSeconds ||
            JSON.stringify(prev.options) !== JSON.stringify(next.options) ||
            JSON.stringify(prev.correctIndices) !==
              JSON.stringify(next.correctIndices) ||
            JSON.stringify(prev.optionExplanations ?? null) !==
              JSON.stringify(next.optionExplanations ?? null) ||
            JSON.stringify(prev.trace ?? null) !==
              JSON.stringify(next.trace ?? null)
          );
        });

        await db.quizzes.put(quiz);
        if (staleIds.length > 0) {
          await pruneBookmarksInTx(staleIds, db);
          await db.questions.bulkDelete(staleIds);
        }
        if (changedQuestions.length > 0) {
          await db.questions.bulkPut(changedQuestions);
        }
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

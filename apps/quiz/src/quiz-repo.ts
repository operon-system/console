import type { Table } from 'dexie';

import type {
  CreateQuizRequest,
  ImportQuizRequest,
  QuizAttemptRecord,
  QuizAttemptResultRecord,
  QuizDetailRecord,
  QuizQuestionRecord,
  QuizResponseDetailRecord,
  QuizSummaryRecord,
  SubmitQuizAttemptRequest,
} from '@operon/quiz-core';

import type { PackRow, QuizDatabase, QuizRow } from './db';

import {
  normalizeDifficulty,
  parseQuizCsvQuestions,
  parseQuizJsonQuestions,
  sanitizeQuestion,
  validatePackQuestions,
} from '@operon/quiz-core';

import { quizDb } from './db';

function nowIso(): string {
  return new Date().toISOString();
}

function shiftIso(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 86_400_000).toISOString();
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

  const summaries = quizzes
    .filter(
      (q) =>
        !needle ||
        q.title.toLowerCase().includes(needle) ||
        q.description.toLowerCase().includes(needle) ||
        q.category.toLowerCase().includes(needle) ||
        (q.tags ?? []).some((tag) => tag.toLowerCase().includes(needle)),
    )
    .map((quiz) => {
      const own = questions.filter((q) => q.quizId === quiz.id);
      const tries = attempts
        .filter((a) => a.quizId === quiz.id)
        .toSorted((a, b) => b.completedAt.localeCompare(a.completedAt));
      const last = tries[0];
      return {
        attemptCount: tries.length,
        category: quiz.category,
        createdAt: quiz.createdAt,
        description: quiz.description,
        difficulty: quiz.difficulty,
        id: quiz.id,
        lastScorePct:
          last && last.maxScore > 0
            ? Math.round((last.score * 100) / last.maxScore)
            : null,
        logo: quiz.logo ?? '',
        mistakesCount: own.filter((q) => q.wrongCount > 0).length,
        questionCount: own.length,
        source: quiz.source,
        tags: quiz.tags ?? [],
        title: quiz.title,
        updatedAt: quiz.updatedAt,
      };
    });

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
    tags:
      request.tags?.map((t) => t.trim().toLowerCase()).filter(Boolean) ?? [],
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

  await db.transaction('rw', [db.quizzes, db.questions], async () => {
    await db.quizzes.put(quiz);
    await db.questions.bulkPut(questions);
  });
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
  const existing = await db.quizzes.get(id);
  if (!existing) throw new Error('Quiz not found.');
  const title = request.title.trim();
  if (!title) {
    throw new Error('Quiz title cannot be empty. Enter a title for the quiz.');
  }
  if (request.questions.length === 0) {
    throw new Error('A quiz must contain at least one question.');
  }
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
    title,
    updatedAt: timestamp,
  };
  const questions: QuizQuestionRecord[] = request.questions.map((raw, idx) => {
    const q = sanitizeQuestion(raw);
    const match =
      (raw.id ? byId.get(raw.id) : undefined) ??
      byText.get(q.question.trim().toLowerCase());
    const preserve = match && !keptIds.has(match.id) ? match : undefined;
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
  });
  const staleIds = existingQuestions
    .map((q) => q.id)
    .filter((qid) => !keptIds.has(qid));

  await db.transaction('rw', [db.quizzes, db.questions], async () => {
    await db.quizzes.put(quiz);
    if (staleIds.length > 0) {
      await db.questions.bulkDelete(staleIds);
    }
    await db.questions.bulkPut(questions);
  });
  return { ...quiz, questions };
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
  const existing = await getQuiz(quizId, db);
  if (!existing) throw new Error('Quiz not found.');
  const format = payload.format.trim().toLowerCase();
  let rawQuestions;
  if (format === 'csv') {
    rawQuestions = parseQuizCsvQuestions(payload.content);
  } else if (format === 'json') {
    rawQuestions = parseQuizJsonQuestions(payload.content);
  } else {
    throw new Error("Unsupported import format. Use 'csv' or 'json'.");
  }
  if (rawQuestions.length === 0) {
    throw new Error('Imported payload produced zero questions.');
  }
  const seen = new Set(
    existing.questions.map((q) => q.question.trim().toLowerCase()),
  );
  const toInsert: QuizQuestionRecord[] = [];
  let skippedCount = 0;
  let orderNo = existing.questions.length;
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
  const updatedAt = nowIso();
  await db.transaction('rw', [db.quizzes, db.questions], async () => {
    if (toInsert.length > 0) {
      await db.questions.bulkPut(toInsert);
      await db.quizzes.update(quizId, { updatedAt });
    }
  });
  const quiz = await getQuiz(quizId, db);
  if (!quiz) throw new Error('Quiz not found.');
  return { addedCount: toInsert.length, quiz, skippedCount };
}

export async function getAnsweredQuestionIds(
  quizId: string,
  db: QuizDatabase = quizDb,
): Promise<Set<string>> {
  const rows = await db.responses.where('quizId').equals(quizId).toArray();
  return new Set(rows.map((r) => r.questionId));
}

export interface QuizBackupPayload {
  attempts: QuizAttemptRecord[];
  exportedAt: string;
  packs: PackRow[];
  questions: QuizQuestionRecord[];
  quizzes: QuizRow[];
  responses: {
    attemptId: string;
    id: string;
    isCorrect: boolean;
    questionId: string;
    quizId: string;
    responseMs: number;
    selectedIndices: number[];
  }[];
  version: 1;
}

export async function exportAllQuizData(
  db: QuizDatabase = quizDb,
): Promise<QuizBackupPayload> {
  const [quizzes, questions, attempts, responses, packs] = await Promise.all([
    db.quizzes.toArray(),
    db.questions.toArray(),
    db.attempts.toArray(),
    db.responses.toArray(),
    db.packs.toArray(),
  ]);
  return {
    attempts,
    exportedAt: nowIso(),
    packs,
    questions,
    quizzes,
    responses,
    version: 1,
  };
}

/** Merges a full JSON backup back into IndexedDB without wiping unrelated quizzes. */
export async function importAllQuizData(
  raw: unknown,
  db: QuizDatabase = quizDb,
): Promise<{ quizzes: number; questions: number }> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid backup file.');
  }
  const data = raw as Partial<QuizBackupPayload>;
  if (!Array.isArray(data.quizzes) || !Array.isArray(data.questions)) {
    throw new TypeError('Backup file is missing quizzes or questions.');
  }
  const attempts = Array.isArray(data.attempts) ? data.attempts : [];
  const responses = Array.isArray(data.responses) ? data.responses : [];
  const packs = Array.isArray(data.packs) ? data.packs : [];
  await db.transaction(
    'rw',
    [db.quizzes, db.questions, db.attempts, db.responses, db.packs],
    async () => {
      if (data.quizzes && data.quizzes.length > 0) {
        await db.quizzes.bulkPut(data.quizzes);
      }
      if (data.questions && data.questions.length > 0) {
        await db.questions.bulkPut(data.questions);
      }
      if (attempts.length > 0) await db.attempts.bulkPut(attempts);
      if (responses.length > 0) await db.responses.bulkPut(responses);
      if (packs.length > 0) await db.packs.bulkPut(packs);
    },
  );
  return {
    questions: data.questions.length,
    quizzes: data.quizzes.length,
  };
}

export async function importQuiz(
  request: ImportQuizRequest,
  db: QuizDatabase = quizDb,
): Promise<QuizDetailRecord> {
  const format = request.format.trim().toLowerCase();
  let rawQuestions;
  if (format === 'csv') {
    rawQuestions = parseQuizCsvQuestions(request.content);
  } else if (format === 'json') {
    rawQuestions = parseQuizJsonQuestions(request.content);
  } else {
    throw new Error("Unsupported import format. Use 'csv' or 'json'.");
  }
  if (rawQuestions.length === 0) {
    throw new Error('Imported payload produced zero questions.');
  }
  return createQuiz(
    {
      category: request.category,
      description: request.description,
      difficulty: request.difficulty,
      questions: rawQuestions,
      source: format,
      title: request.title,
    },
    db,
  );
}

export async function deleteQuiz(
  id: string,
  db: QuizDatabase = quizDb,
): Promise<void> {
  await db.transaction(
    'rw',
    [db.quizzes, db.questions, db.attempts, db.responses, db.packs],
    async () => {
      const existing = await db.quizzes.get(id);
      if (!existing) throw new Error('Quiz not found.');
      await db.questions.where('quizId').equals(id).delete();
      await db.attempts.where('quizId').equals(id).delete();
      await db.responses.where('quizId').equals(id).delete();
      await db.packs.where('quizId').equals(id).delete();
      await db.quizzes.delete(id);
    },
  );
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

export async function listAttempts(
  quizId: string,
  db: QuizDatabase = quizDb,
): Promise<QuizAttemptRecord[]> {
  const rows = await db.attempts.where('quizId').equals(quizId).toArray();
  return rows
    .toSorted((a, b) => b.completedAt.localeCompare(a.completedAt))
    .slice(0, 30);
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
      maxPoints: q.points,
      options: q.options,
      pointsEarned: row.isCorrect ? q.points : 0,
      question: q.question,
      questionId: q.id,
      responseMs: row.responseMs,
      selectedIndices: row.selectedIndices,
    });
  }
  return { attempt: latest, responses };
}

export async function submitAttempt(
  quizId: string,
  request: SubmitQuizAttemptRequest,
  db: QuizDatabase = quizDb,
): Promise<QuizAttemptResultRecord> {
  const quiz = await getQuiz(quizId, db);
  if (!quiz) throw new Error('Quiz not found.');
  if (request.answers.length === 0) {
    throw new Error('Submit at least one response.');
  }
  const questionMap = new Map(quiz.questions.map((q) => [q.id, q]));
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
  const responseRows: {
    attemptId: string;
    id: string;
    isCorrect: boolean;
    questionId: string;
    quizId: string;
    responseMs: number;
    selectedIndices: number[];
  }[] = [];
  const updates: QuizQuestionRecord[] = [];

  for (const ans of request.answers) {
    const q = questionMap.get(ans.questionId);
    if (!q) continue;
    totalQuestions += 1;
    maxScore += q.points;

    const selected = [
      ...new Set(
        ans.selectedIndices.filter((idx) => idx >= 0 && idx < q.options.length),
      ),
    ].toSorted((a, b) => a - b);
    const expected = [...new Set(q.correctIndices)].toSorted((a, b) => a - b);
    const isCorrect =
      q.questionType === 'survey'
        ? selected.length > 0
        : expected.length > 0 &&
          selected.length === expected.length &&
          expected.every((val, idx) => val === selected[idx]);
    const pointsEarned = isCorrect ? q.points : 0;
    const responseMs = Math.max(0, ans.responseMs ?? 0);
    const reviewedAt = nowIso();

    if (isCorrect) {
      correctCount += 1;
      score += q.points;
      updates.push({
        ...q,
        lastReviewedAt: reviewedAt,
        nextReviewAt: q.wrongCount <= 1 ? null : shiftIso(reviewedAt, 3),
        wrongCount: Math.max(0, q.wrongCount - 1),
      });
    } else {
      updates.push({
        ...q,
        lastReviewedAt: reviewedAt,
        nextReviewAt: shiftIso(reviewedAt, 1),
        wrongCount: q.wrongCount + 1,
      });
    }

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
      maxPoints: q.points,
      options: q.options,
      pointsEarned,
      question: q.question,
      questionId: q.id,
      responseMs,
      selectedIndices: selected,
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

  await db.transaction(
    'rw',
    [db.attempts, db.questions, db.responses],
    async () => {
      await db.attempts.put(attempt);
      await db.questions.bulkPut(updates);
      await db.responses.bulkPut(responseRows);
    },
  );

  return { attempt, responses };
}

export interface HubPackInput {
  category: string;
  comparisons?: unknown[];
  description: string;
  difficulty: string;
  id: string;
  language: string;
  lessons?: unknown[];
  logo?: string;
  questions: unknown;
  slug?: string;
  tags?: string[];
  terms?: unknown[];
  title: string;
  version: number;
}

export interface HubPackSummary {
  category: string;
  description: string;
  difficulty: string;
  hasLearning?: boolean;
  id: string;
  language: string;
  logo?: string;
  questionCount: number;
  slug?: string;
  tags: string[];
  title: string;
  updatedAt: string;
  version: number;
}

export async function listInstalledPacks(
  db: QuizDatabase = quizDb,
): Promise<PackRow[]> {
  return db.packs.toArray();
}

function questionMergeKey(question: QuizQuestionRecord): string {
  return `${question.question.trim().toLowerCase()}|${[
    ...question.correctIndices,
  ]
    .toSorted((a, b) => a - b)
    .join(',')}`;
}

/** Installs or updates a hub pack. Existing review state is kept for questions whose text and answer key did not change. */
export async function installPack(
  pack: HubPackInput,
  db: QuizDatabase = quizDb,
): Promise<{ quizId: string; version: number }> {
  const { errors, questions } = validatePackQuestions(pack.questions);
  if (errors.length > 0) {
    throw new Error(`Pack validation failed: ${errors.join('; ')}`);
  }
  const quizId = `quiz_pack_${pack.id}`;
  const timestamp = nowIso();

  await db.transaction('rw', [db.quizzes, db.questions, db.packs], async () => {
    const existingQuiz = await db.quizzes.get(quizId);
    const oldQuestions = await db.questions
      .where('quizId')
      .equals(quizId)
      .toArray();
    const oldByKey = new Map(oldQuestions.map((q) => [questionMergeKey(q), q]));
    const newQuestions: QuizQuestionRecord[] = questions.map((raw, idx) => {
      const q = sanitizeQuestion(raw);
      const candidate = {
        ...q,
        id: '',
        orderNo: idx,
        quizId,
        wrongCount: 0,
      } as QuizQuestionRecord;
      const old = oldByKey.get(questionMergeKey(candidate));
      return {
        ...candidate,
        id: old?.id ?? newId('qq'),
        lastReviewedAt: old?.lastReviewedAt ?? null,
        nextReviewAt: old?.nextReviewAt ?? null,
        wrongCount: old?.wrongCount ?? 0,
      };
    });

    await db.questions.where('quizId').equals(quizId).delete();
    await db.questions.bulkPut(newQuestions);
    await db.quizzes.put({
      category: pack.category.trim() || 'general',
      createdAt: existingQuiz?.createdAt ?? timestamp,
      description: pack.description.trim(),
      difficulty: normalizeDifficulty(pack.difficulty),
      id: quizId,
      logo: pack.logo?.trim() ?? '',
      source: `hub:${pack.id}@${pack.version}`,
      tags: pack.tags ?? [],
      title: pack.title.trim(),
      updatedAt: timestamp,
    });
    await db.packs.put({
      comparisons: pack.comparisons ?? [],
      id: pack.id,
      installedAt: timestamp,
      lessons: pack.lessons ?? [],
      quizId,
      terms: pack.terms ?? [],
      version: pack.version,
    });
  });

  return { quizId, version: pack.version };
}

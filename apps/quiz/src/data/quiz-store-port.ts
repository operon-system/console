import type {
  CreateQuizRequest,
  ImportQuizRequest,
  QuizAttemptRecord,
  QuizAttemptResultRecord,
  QuizDetailRecord,
  QuizQuestionRecord,
  QuizSummaryRecord,
  SubmitQuizAttemptRequest,
} from '@operon/quiz-core';

import type { PackRow, QuizChangeEvent, QuizDatabase } from '../db';
import type {
  AppendQuizResult,
  CrossDeckSubmitSummary,
  HubPackInput,
  QuizBackupPayload,
  UpdateQuizInput,
} from '../quiz-repo';

import { quizDb } from '../db';
import {
  appendQuizQuestions,
  createQuiz,
  deleteQuiz,
  exportAllQuizData,
  getAnsweredQuestionIds,
  getAttemptResult,
  getLatestAttemptResult,
  getQuiz,
  importAllQuizData,
  importQuiz,
  installPack,
  listAttempts,
  listBookmarkedQuestions,
  listDueQuestions,
  listInstalledPacks,
  listMistakes,
  listQuizzes,
  loadBookmarkedQuestionIds,
  submitAttempt,
  submitCrossDeckAttempt,
  subscribeQuizChanges,
  toggleQuestionBookmark,
  updateQuiz,
} from '../quiz-repo';

export interface QuizCatalogPort {
  appendQuizQuestions: (
    quizId: string,
    payload: { content: string; format: string },
  ) => Promise<AppendQuizResult>;
  createQuiz: (request: CreateQuizRequest) => Promise<QuizDetailRecord>;
  deleteQuiz: (id: string) => Promise<void>;
  getQuiz: (id: string) => Promise<null | QuizDetailRecord>;
  importQuiz: (request: ImportQuizRequest) => Promise<QuizDetailRecord>;
  installPack: (
    pack: HubPackInput,
  ) => Promise<{ quizId: string; version: number }>;
  listInstalledPacks: () => Promise<PackRow[]>;
  listQuizzes: (search?: string) => Promise<QuizSummaryRecord[]>;
  subscribeChanges: (cb: (event: QuizChangeEvent) => void) => () => void;
  updateQuiz: (
    id: string,
    request: UpdateQuizInput,
  ) => Promise<QuizDetailRecord>;
}

export interface QuizAttemptPort {
  getAnsweredQuestionIds: (quizId: string) => Promise<Set<string>>;
  getAttemptResult: (
    quizId: string,
    attemptId: string,
  ) => Promise<null | QuizAttemptResultRecord>;
  getLatestAttemptResult: (
    quizId: string,
  ) => Promise<null | QuizAttemptResultRecord>;
  listAttempts: (quizId: string) => Promise<QuizAttemptRecord[]>;
  listDueQuestions: (asOfIso?: string) => Promise<QuizQuestionRecord[]>;
  listMistakes: (quizId: string) => Promise<QuizQuestionRecord[]>;
  submitAttempt: (
    quizId: string,
    request: SubmitQuizAttemptRequest,
  ) => Promise<QuizAttemptResultRecord>;
  submitCrossDeckAttempt: (
    mode: 'bookmarked' | 'due',
    durationMs: number,
    answers: SubmitQuizAttemptRequest['answers'],
  ) => Promise<CrossDeckSubmitSummary>;
}

export interface QuizBookmarkPort {
  listBookmarkedQuestions: () => Promise<QuizQuestionRecord[]>;
  loadBookmarkedQuestionIds: () => Promise<Set<string>>;
  toggleQuestionBookmark: (questionId: string) => Promise<boolean>;
}

export interface QuizBackupPort {
  exportAllQuizData: () => Promise<QuizBackupPayload>;
  importAllQuizData: (
    raw: unknown,
  ) => Promise<{ questions: number; quizzes: number }>;
}

/** Composed persistence port keeping backwards compatibility while letting new code depend on narrow role ports. */
export interface QuizRepository
  extends QuizAttemptPort, QuizBackupPort, QuizBookmarkPort, QuizCatalogPort {}

/** Creates a QuizRepository backed by a Dexie QuizDatabase instance. */
export function createDexieQuizRepository(
  db: QuizDatabase = quizDb,
): QuizRepository {
  return {
    appendQuizQuestions: (quizId, payload) =>
      appendQuizQuestions(quizId, payload, db),
    createQuiz: (request) => createQuiz(request, db),
    deleteQuiz: (id) => deleteQuiz(id, db),
    exportAllQuizData: () => exportAllQuizData(db),
    getAnsweredQuestionIds: (quizId) => getAnsweredQuestionIds(quizId, db),
    getAttemptResult: (quizId, attemptId) =>
      getAttemptResult(quizId, attemptId, db),
    getLatestAttemptResult: (quizId) => getLatestAttemptResult(quizId, db),
    getQuiz: (id) => getQuiz(id, db),
    importAllQuizData: (raw) => importAllQuizData(raw, db),
    importQuiz: (request) => importQuiz(request, db),
    installPack: (pack) => installPack(pack, db),
    listAttempts: (quizId) => listAttempts(quizId, db),
    listBookmarkedQuestions: () => listBookmarkedQuestions(db),
    listDueQuestions: (asOfIso) => listDueQuestions(asOfIso, db),
    listInstalledPacks: () => listInstalledPacks(db),
    listMistakes: (quizId) => listMistakes(quizId, db),
    listQuizzes: (search) => listQuizzes(search, db),
    loadBookmarkedQuestionIds: () => loadBookmarkedQuestionIds(db),
    submitAttempt: (quizId, request) => submitAttempt(quizId, request, db),
    submitCrossDeckAttempt: (mode, durationMs, answers) =>
      submitCrossDeckAttempt(mode, durationMs, answers, db),
    subscribeChanges: subscribeQuizChanges,
    toggleQuestionBookmark: (questionId) =>
      toggleQuestionBookmark(questionId, db),
    updateQuiz: (id, request) => updateQuiz(id, request, db),
  };
}

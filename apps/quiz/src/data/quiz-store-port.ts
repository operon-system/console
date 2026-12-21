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
  getLatestAttemptResult,
  getQuiz,
  importAllQuizData,
  importQuiz,
  installPack,
  listAttempts,
  listInstalledPacks,
  listMistakes,
  listQuizzes,
  submitAttempt,
  subscribeQuizChanges,
  updateQuiz,
} from '../quiz-repo';

/** Narrow persistence port enabling stores and tests to swap repository implementations. */
export interface QuizRepository {
  appendQuizQuestions: (
    quizId: string,
    payload: { content: string; format: string },
  ) => Promise<AppendQuizResult>;
  createQuiz: (request: CreateQuizRequest) => Promise<QuizDetailRecord>;
  deleteQuiz: (id: string) => Promise<void>;
  exportAllQuizData: () => Promise<QuizBackupPayload>;
  getAnsweredQuestionIds: (quizId: string) => Promise<Set<string>>;
  getLatestAttemptResult: (
    quizId: string,
  ) => Promise<null | QuizAttemptResultRecord>;
  getQuiz: (id: string) => Promise<null | QuizDetailRecord>;
  importAllQuizData: (
    raw: unknown,
  ) => Promise<{ questions: number; quizzes: number }>;
  importQuiz: (request: ImportQuizRequest) => Promise<QuizDetailRecord>;
  installPack: (
    pack: HubPackInput,
  ) => Promise<{ quizId: string; version: number }>;
  listAttempts: (quizId: string) => Promise<QuizAttemptRecord[]>;
  listInstalledPacks: () => Promise<PackRow[]>;
  listMistakes: (quizId: string) => Promise<QuizQuestionRecord[]>;
  listQuizzes: (search?: string) => Promise<QuizSummaryRecord[]>;
  submitAttempt: (
    quizId: string,
    request: SubmitQuizAttemptRequest,
  ) => Promise<QuizAttemptResultRecord>;
  subscribeChanges: (cb: (event: QuizChangeEvent) => void) => () => void;
  updateQuiz: (
    id: string,
    request: UpdateQuizInput,
  ) => Promise<QuizDetailRecord>;
}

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
    getLatestAttemptResult: (quizId) => getLatestAttemptResult(quizId, db),
    getQuiz: (id) => getQuiz(id, db),
    importAllQuizData: (raw) => importAllQuizData(raw, db),
    importQuiz: (request) => importQuiz(request, db),
    installPack: (pack) => installPack(pack, db),
    listAttempts: (quizId) => listAttempts(quizId, db),
    listInstalledPacks: () => listInstalledPacks(db),
    listMistakes: (quizId) => listMistakes(quizId, db),
    listQuizzes: (search) => listQuizzes(search, db),
    submitAttempt: (quizId, request) => submitAttempt(quizId, request, db),
    subscribeChanges: subscribeQuizChanges,
    updateQuiz: (id, request) => updateQuiz(id, request, db),
  };
}

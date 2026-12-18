import type { Table } from 'dexie';

import type { QuizAttemptRecord, QuizQuestionRecord } from './types';

import Dexie from 'dexie';

export interface QuizRow {
  category: string;
  createdAt: string;
  description: string;
  difficulty: string;
  id: string;
  source: string;
  title: string;
  updatedAt: string;
}

export interface QuizResponseRow {
  attemptId: string;
  id: string;
  isCorrect: boolean;
  questionId: string;
  quizId: string;
  responseMs: number;
  selectedIndices: number[];
}

export interface QuizMetaRow {
  key: string;
  value: string;
}

export class QuizDatabase extends Dexie {
  attempts!: Table<QuizAttemptRecord, string>;
  meta!: Table<QuizMetaRow, string>;
  questions!: Table<QuizQuestionRecord, string>;
  quizzes!: Table<QuizRow, string>;
  responses!: Table<QuizResponseRow, string>;

  constructor(name = 'operon-quiz') {
    super(name);
    this.version(1).stores({
      attempts: 'id, quizId, completedAt',
      meta: 'key',
      questions: 'id, quizId, [quizId+orderNo], wrongCount',
      quizzes: 'id, category, updatedAt',
      responses: 'id, attemptId, quizId, questionId',
    });
  }
}

export const quizDb = new QuizDatabase();

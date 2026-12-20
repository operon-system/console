import type { Table } from 'dexie';

import type { QuizAttemptRecord, QuizQuestionRecord } from '@operon/quiz-core';

import Dexie from 'dexie';

export interface QuizRow {
  category: string;
  createdAt: string;
  description: string;
  difficulty: string;
  id: string;
  logo?: string;
  source: string;
  tags?: string[];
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

export interface PackRow {
  comparisons?: unknown[];
  id: string;
  installedAt: string;
  lessons?: unknown[];
  quizId: string;
  terms?: unknown[];
  version: number;
}

export class QuizDatabase extends Dexie {
  attempts!: Table<QuizAttemptRecord, string>;
  meta!: Table<QuizMetaRow, string>;
  packs!: Table<PackRow, string>;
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
    this.version(2).stores({
      packs: 'id, quizId',
    });
    this.version(3).stores({
      quizzes: 'id, category, updatedAt',
    });
    this.version(4).stores({
      quizzes: 'id, category, updatedAt',
    });
  }
}

export const quizDb = new QuizDatabase();

import type { Table } from 'dexie';

import type { QuizAttemptRecord, QuizQuestionRecord } from '@operon/quiz-core';

import Dexie from 'dexie';

export interface QuizRow {
  category: string;
  createdAt: string;
  description: string;
  difficulty: string;
  id: string;
  language?: string;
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
    // Retained no-op bumps for backward compatibility with existing v3/v4 client DBs
    // (avoiding Dexie VersionError when opening databases already migrated to v4).
    this.version(3).stores({
      quizzes: 'id, category, updatedAt',
    });
    this.version(4).stores({
      quizzes: 'id, category, updatedAt',
    });
  }
}

export const quizDb = new QuizDatabase();

/** Maps low-level IndexedDB / DOM storage errors into clear, actionable messages. */
export function classifyStorageError(err: unknown): Error {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name: unknown }).name)
      : '';
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return new Error(
      'Browser storage is full. Export a backup and delete unused quizzes to free space.',
      { cause: err },
    );
  }
  if (name === 'SecurityError' || name === 'InvalidStateError') {
    return new Error(
      'Browser storage is blocked or unavailable in this browsing context.',
      { cause: err },
    );
  }
  return err instanceof Error ? err : new Error(String(err), { cause: err });
}

export interface QuizChangeEvent {
  quizId?: string;
  type: 'changed';
}

const QUIZ_CHANNEL_NAME = 'operon-quiz';

function createQuizChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(QUIZ_CHANNEL_NAME);
  } catch {
    return null;
  }
}

/** Broadcasts a local write so other open tabs can refresh their quiz lists. */
export function notifyQuizChanged(quizId?: string): void {
  const channel = createQuizChannel();
  if (!channel) return;
  try {
    const payload: QuizChangeEvent = { quizId, type: 'changed' };
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel.postMessage takes no targetOrigin
    channel.postMessage(payload);
  } catch {
    // Ignore channel errors in restricted browsing contexts.
  } finally {
    channel.close();
  }
}

/** Subscribes to cross-tab quiz write events; returns an unsubscribe function. */
export function subscribeQuizChanges(
  cb: (event: QuizChangeEvent) => void,
): () => void {
  const channel = createQuizChannel();
  if (!channel) return () => {};
  const listener = (message: MessageEvent<unknown>) => {
    const data = message.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const record = data as Partial<QuizChangeEvent>;
    if (record.type !== 'changed') return;
    cb({
      quizId: typeof record.quizId === 'string' ? record.quizId : undefined,
      type: 'changed',
    });
  };
  channel.addEventListener('message', listener);
  return () => {
    channel.removeEventListener('message', listener);
    channel.close();
  };
}

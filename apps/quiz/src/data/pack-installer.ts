import type { QuizQuestionRecord } from '@operon/quiz-core';

import type { PackRow, QuizDatabase } from '../db';

import { validateQuizPack } from '@operon/quiz-core';

import { classifyStorageError, notifyQuizChanged, quizDb } from '../db';
import { pruneBookmarksInTx } from './bookmarks';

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
  sourcePrefix?: 'hub' | 'local';
  tags?: string[];
  terms?: unknown[];
  title: string;
  version: number;
}

export type HubDownloadPeriod = 'day' | 'month' | 'total' | 'week' | 'year';

export interface HubDownloadStats {
  day: number;
  month: number;
  total: number;
  week: number;
  year: number;
}

export interface HubPackSummary {
  category: string;
  description: string;
  difficulty: string;
  downloads?: HubDownloadStats;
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

function newQuestionId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `qq_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function questionMergeKey(question: QuizQuestionRecord): string {
  return `${question.question.trim().toLowerCase()}|${[
    ...question.correctIndices,
  ]
    .toSorted((a, b) => a - b)
    .join(',')}`;
}

export async function listInstalledPacks(
  db: QuizDatabase = quizDb,
): Promise<PackRow[]> {
  return db.packs.toArray();
}

/** Validates and installs or updates a hub pack, preserving review state for unchanged text + key. */
export async function installPack(
  pack: HubPackInput,
  db: QuizDatabase = quizDb,
): Promise<{ quizId: string; version: number }> {
  if (
    typeof pack.version !== 'number' ||
    !Number.isInteger(pack.version) ||
    pack.version < 1
  ) {
    throw new Error('Pack version must be a positive integer.');
  }

  const candidate: Record<string, unknown> = {
    category: pack.category,
    description: pack.description,
    difficulty: pack.difficulty,
    id: pack.id,
    language: pack.language,
    questions: pack.questions,
    title: pack.title,
  };
  if (pack.logo !== undefined) candidate.logo = pack.logo;
  if (pack.slug !== undefined && pack.slug !== '') candidate.slug = pack.slug;
  if (pack.tags !== undefined) candidate.tags = pack.tags;
  if (pack.lessons !== undefined) candidate.lessons = pack.lessons;
  if (pack.terms !== undefined) candidate.terms = pack.terms;
  if (pack.comparisons !== undefined) candidate.comparisons = pack.comparisons;

  const validated = validateQuizPack(candidate);
  const quizId = `quiz_pack_${validated.id}`;
  const timestamp = new Date().toISOString();

  try {
    await db.transaction(
      'rw',
      [db.quizzes, db.questions, db.packs, db.meta],
      async () => {
        const existingQuiz = await db.quizzes.get(quizId);
        const rawOldQuestions = await db.questions
          .where('quizId')
          .equals(quizId)
          .toArray();
        const oldQuestions = rawOldQuestions.toSorted(
          (a, b) => a.orderNo - b.orderNo || a.id.localeCompare(b.id),
        );

        // Queue matches per merge key so duplicate keys pair deterministically without colliding IDs.
        const oldQueues = new Map<string, QuizQuestionRecord[]>();
        for (const oldQ of oldQuestions) {
          const key = questionMergeKey(oldQ);
          const list = oldQueues.get(key);
          if (list) list.push(oldQ);
          else oldQueues.set(key, [oldQ]);
        }

        const newQuestions: QuizQuestionRecord[] = validated.questions.map(
          (q, idx) => {
            const draft: QuizQuestionRecord = {
              ...q,
              id: '',
              orderNo: idx,
              quizId,
              wrongCount: 0,
            };
            const old = oldQueues.get(questionMergeKey(draft))?.shift();
            return {
              ...draft,
              id: old?.id ?? newQuestionId(),
              lastReviewedAt: old?.lastReviewedAt ?? null,
              nextReviewAt: old?.nextReviewAt ?? null,
              wrongCount: old?.wrongCount ?? 0,
            };
          },
        );

        const keptIds = new Set(newQuestions.map((q) => q.id));
        const staleIds = oldQuestions
          .map((q) => q.id)
          .filter((qid) => !keptIds.has(qid));
        if (staleIds.length > 0) {
          await pruneBookmarksInTx(staleIds, db);
        }
        await db.questions.where('quizId').equals(quizId).delete();
        await db.questions.bulkPut(newQuestions);
        await db.quizzes.put({
          category: validated.category,
          createdAt: existingQuiz?.createdAt ?? timestamp,
          description: validated.description,
          difficulty: validated.difficulty,
          id: quizId,
          language: validated.language,
          logo: validated.logo,
          source: `${pack.sourcePrefix ?? 'hub'}:${validated.id}@${pack.version}`,
          tags: validated.tags,
          title: validated.title,
          updatedAt: timestamp,
        });
        await db.packs.put({
          comparisons: validated.comparisons ?? [],
          id: validated.id,
          installedAt: timestamp,
          lessons: validated.lessons ?? [],
          quizId,
          terms: validated.terms ?? [],
          version: pack.version,
        });
      },
    );
  } catch (error) {
    throw classifyStorageError(error);
  }

  notifyQuizChanged(quizId);
  return { quizId, version: pack.version };
}

import { afterEach, describe, expect, it } from 'vitest';

import { exportAllQuizData, importAllQuizData } from '../data/backup';
import {
  listBookmarkedQuestions,
  loadBookmarkedQuestionIds,
  toggleQuestionBookmark,
} from '../data/bookmarks';
import { installPack } from '../data/pack-installer';
import { QuizDatabase } from '../db';
import {
  createQuiz,
  deleteQuiz,
  getLatestAttemptResult,
  listDueQuestions,
  listQuizzes,
  submitAttempt,
  submitCrossDeckAttempt,
  updateQuiz,
} from '../quiz-repo';
import { buildBreakdownStats } from '../utils/results-analysis';
import {
  buildSharedQuizUrl,
  decodeSharedQuizFromHash,
  MAX_SHARE_ENCODED_CHARS,
  SHARE_HASH_PREFIX,
} from '../utils/share-link';

let dbSeq = 0;
const createdDbs: QuizDatabase[] = [];

function makeDb(): QuizDatabase {
  dbSeq += 1;
  const db = new QuizDatabase(`operon-quiz-g1-${Date.now()}-${dbSeq}`);
  createdDbs.push(db);
  return db;
}

afterEach(async () => {
  await Promise.all(
    createdDbs.splice(0).map(async (db) => {
      db.close();
      await db.delete();
    }),
  );
});

describe('group 1 quiz features', () => {
  it('tracks due-today SM-2 questions across decks and submits atomically', async () => {
    const db = makeDb();
    const q1 = await createQuiz(
      {
        questions: [
          {
            correctIndices: [0],
            level: 'apply',
            options: ['A', 'B'],
            question: 'Deck 1 Q1',
            topic: 'loops',
          },
        ],
        title: 'Deck 1',
      },
      db,
    );
    const q2 = await createQuiz(
      {
        questions: [
          {
            correctIndices: [1],
            level: 'recognize',
            options: ['X', 'Y'],
            question: 'Deck 2 Q1',
            topic: 'strings',
          },
        ],
        title: 'Deck 2',
      },
      db,
    );

    const pastIso = '2020-01-01T00:00:00.000Z';
    const futureIso = '2099-01-01T00:00:00.000Z';
    const id1 = q1.questions[0]?.id ?? '';
    const id2 = q2.questions[0]?.id ?? '';
    await db.questions.update(id1, { nextReviewAt: pastIso });
    await db.questions.update(id2, { nextReviewAt: futureIso });

    const summaries = await listQuizzes(undefined, db);
    const sum1 = summaries.find((s) => s.id === q1.id);
    const sum2 = summaries.find((s) => s.id === q2.id);
    expect(sum1?.dueCount).toBe(1);
    expect(sum2?.dueCount).toBe(0);

    const due = await listDueQuestions(undefined, db);
    expect(due.map((q) => q.id)).toEqual([id1]);

    // Put both due and submit cross-deck
    await db.questions.update(id2, { nextReviewAt: pastIso });
    const summary = await submitCrossDeckAttempt(
      'due',
      15_000,
      [
        { questionId: id1, responseMs: 3000, selectedIndices: [0] },
        { questionId: id2, responseMs: 4000, selectedIndices: [0] },
      ],
      db,
    );
    expect(summary.totalQuestions).toBe(2);
    expect(summary.correctCount).toBe(1);
    expect(summary.accuracyPct).toBe(50);

    // After submitting, both decks received per-quiz attempt rows and updated schedules.
    const d1Attempts = await db.attempts
      .where('quizId')
      .equals(q1.id)
      .toArray();
    const d2Attempts = await db.attempts
      .where('quizId')
      .equals(q2.id)
      .toArray();
    expect(d1Attempts).toHaveLength(1);
    expect(d1Attempts[0]?.mode).toBe('due');
    expect(d2Attempts).toHaveLength(1);
    const updated1 = await db.questions.get(id1);
    expect(updated1?.nextReviewAt).not.toBe(pastIso);
  });

  it('persists bookmarks across queries and cleans them up when a quiz is deleted', async () => {
    const db = makeDb();
    const quiz = await createQuiz(
      {
        questions: [
          {
            correctIndices: [0],
            options: ['Yes', 'No'],
            question: 'Bookmark me',
          },
          {
            correctIndices: [1],
            options: ['One', 'Two'],
            question: 'Leave me',
          },
        ],
        title: 'Bookmarks Deck',
      },
      db,
    );

    const qid = quiz.questions[0]?.id ?? '';
    expect(await toggleQuestionBookmark(qid, db)).toBe(true);
    const savedIds = await loadBookmarkedQuestionIds(db);
    expect(savedIds.has(qid)).toBe(true);
    const savedQuestions = await listBookmarkedQuestions(db);
    expect(savedQuestions.map((q) => q.id)).toEqual([qid]);

    // Deleting the quiz removes orphaned bookmarks atomically.
    await deleteQuiz(quiz.id, db);
    const afterDeleteIds = await loadBookmarkedQuestionIds(db);
    expect(afterDeleteIds.size).toBe(0);
    expect(await listBookmarkedQuestions(db)).toEqual([]);

    // Re-create and verify toggle-off.
    const quiz2 = await createQuiz(
      {
        questions: [
          {
            correctIndices: [0],
            options: ['A', 'B'],
            question: 'Toggle off',
          },
        ],
        title: 'Bookmarks Deck 2',
      },
      db,
    );
    const qid2 = quiz2.questions[0]?.id ?? '';
    expect(await toggleQuestionBookmark(qid2, db)).toBe(true);
    expect(await toggleQuestionBookmark(qid2, db)).toBe(false);
    const afterToggleIds = await loadBookmarkedQuestionIds(db);
    expect(afterToggleIds.size).toBe(0);
  });

  it('preserves topic and level on results and sorts weakest areas first', async () => {
    const db = makeDb();
    const quiz = await createQuiz(
      {
        questions: [
          {
            correctIndices: [0],
            level: 'apply',
            options: ['A', 'B'],
            question: 'Hard Q1',
            topic: 'concurrency',
          },
          {
            correctIndices: [0],
            level: 'apply',
            options: ['A', 'B'],
            question: 'Hard Q2',
            topic: 'concurrency',
          },
          {
            correctIndices: [0],
            level: 'recognize',
            options: ['A', 'B'],
            question: 'Easy Q1',
            topic: 'syntax',
          },
        ],
        title: 'Analysis Deck',
      },
      db,
    );

    const [c1, c2, s1] = quiz.questions;
    const submitted = await submitAttempt(
      quiz.id,
      {
        answers: [
          { questionId: c1?.id ?? '', responseMs: 5000, selectedIndices: [1] },
          { questionId: c2?.id ?? '', responseMs: 7000, selectedIndices: [0] },
          { questionId: s1?.id ?? '', responseMs: 2000, selectedIndices: [0] },
        ],
        durationMs: 14_000,
      },
      db,
    );
    expect(submitted.responses[0]?.topic).toBe('concurrency');
    expect(submitted.responses[0]?.level).toBe('apply');

    const rebuilt = await getLatestAttemptResult(quiz.id, db);
    const stats = buildBreakdownStats(rebuilt?.responses ?? []);
    expect(stats.topics.map((t) => t.key)).toEqual(['concurrency', 'syntax']);
    expect(stats.topics[0]).toMatchObject({
      accuracyPct: 50,
      avgResponseMs: 6000,
      correct: 1,
      total: 2,
    });
    expect(stats.levels.map((l) => l.key)).toEqual(['apply', 'recognize']);
  });

  it('round-trips compressed zero-backend share URLs and rejects invalid payloads', async () => {
    const encoded = await buildSharedQuizUrl(
      {
        category: 'toan-lop-9',
        createdAt: '2026-12-21T00:00:00.000Z',
        description: 'Đề ôn tập ngắn',
        difficulty: 'medium',
        id: 'local_1',
        questions: [
          {
            correctIndices: [0],
            durationSeconds: 45,
            explanation: 'Căn bậc hai số học luôn không âm.',
            hint: 'Kiểm tra dấu',
            id: 'q1',
            level: 'understand',
            mediaContent: 'data:image/png;base64,AAAA',
            mediaType: 'image_data',
            options: ['3', '-3'],
            orderNo: 0,
            points: 1,
            question: 'Căn bậc hai số học của 9 là?',
            questionType: 'single',
            quizId: 'local_1',
            topic: 'can-thuc',
            wrongCount: 0,
          },
          {
            correctIndices: [1],
            durationSeconds: 60,
            explanation: '',
            id: 'q2',
            mediaContent: 'System.out.println(1 + 2);',
            mediaType: 'code',
            options: ['12', '3'],
            orderNo: 1,
            points: 2,
            question: 'Output là gì?',
            questionType: 'single',
            quizId: 'local_1',
            wrongCount: 0,
          },
        ],
        source: 'manual',
        tags: ['toan-lop-9'],
        title: 'Đề tự tạo Toán 9',
        updatedAt: '2026-12-21T00:00:00.000Z',
      },
      'https://quiz.tuquet.com/',
    );

    expect(encoded.qrSafe).toBe(true);
    expect(
      encoded.url.startsWith(`https://quiz.tuquet.com/${SHARE_HASH_PREFIX}`),
    ).toBe(true);

    const hash = encoded.url.slice('https://quiz.tuquet.com/'.length);
    const decoded = await decodeSharedQuizFromHash(hash);
    expect(decoded.title).toBe('Đề tự tạo Toán 9');
    expect(decoded.source).toBe('share');
    expect(decoded.tags).toEqual(['toan-lop-9']);
    expect(decoded.questions).toHaveLength(2);
    // Inline image_data stripped; code snippet preserved.
    expect(decoded.questions[0]?.mediaType).toBeUndefined();
    expect(decoded.questions[1]?.mediaType).toBe('code');
    expect(decoded.questions[1]?.mediaContent).toBe(
      'System.out.println(1 + 2);',
    );

    await expect(decodeSharedQuizFromHash('#import=not!valid')).rejects.toThrow(
      /invalid characters/i,
    );
    await expect(
      decodeSharedQuizFromHash(
        `#import=${'a'.repeat(MAX_SHARE_ENCODED_CHARS + 1)}`,
      ),
    ).rejects.toThrow(/maximum allowed length/i);
  });

  it('shares canonical /pack/<id> URL for large hub-sourced quizzes instead of compressing questions', async () => {
    const hugeQuestions = Array.from({ length: 120 }, (_, idx) => ({
      correctIndices: [0],
      durationSeconds: 60,
      explanation: 'x'.repeat(1800),
      id: `q_${idx}`,
      mediaContent: '',
      mediaType: 'none' as const,
      options: ['A', 'B', 'C', 'D'],
      orderNo: idx,
      points: 1,
      question: `Question ${idx}?`,
      questionType: 'single' as const,
      quizId: 'quiz_pack_sql-deep-dive-vi',
      wrongCount: 0,
    }));

    const hubShare = await buildSharedQuizUrl(
      {
        category: 'database',
        createdAt: '2026-12-23T00:00:00.000Z',
        description: 'Large Hub pack',
        difficulty: 'hard',
        id: 'quiz_pack_sql-deep-dive-vi',
        questions: hugeQuestions,
        source: 'hub:sql-deep-dive-vi@1',
        title: 'SQL Deep Dive',
        updatedAt: '2026-12-23T00:00:00.000Z',
      },
      'https://quiz.tuquet.com/',
    );
    expect(hubShare).toEqual({
      encodedLength: 0,
      qrSafe: true,
      url: 'https://quiz.tuquet.com/pack/sql-deep-dive-vi',
    });

    await expect(
      buildSharedQuizUrl(
        {
          category: 'database',
          createdAt: '2026-12-23T00:00:00.000Z',
          description: 'Large local pack',
          difficulty: 'hard',
          id: 'local_huge',
          questions: hugeQuestions,
          source: 'local:private-pack@1',
          title: 'Private Pack',
          updatedAt: '2026-12-23T00:00:00.000Z',
        },
        'https://quiz.tuquet.com/',
      ),
    ).rejects.toThrow(/Export JSON instead/);
  });

  it('prunes bookmarks on updateQuiz/installPack and preserves them across backup round-trip', async () => {
    const db = makeDb();
    const created = await createQuiz(
      {
        questions: [
          {
            correctIndices: [0],
            options: ['1', '2'],
            question: 'Keep me?',
          },
          {
            correctIndices: [1],
            options: ['3', '4'],
            question: 'Remove me?',
          },
        ],
        title: 'Bookmark test',
      },
      db,
    );
    const keepId = created.questions[0]?.id ?? '';
    const removeId = created.questions[1]?.id ?? '';
    await toggleQuestionBookmark(keepId, db);
    await toggleQuestionBookmark(removeId, db);

    await updateQuiz(
      created.id,
      {
        questions: [
          {
            correctIndices: [0],
            id: keepId,
            options: ['1', '2'],
            question: 'Keep me?',
          },
        ],
        title: 'Bookmark test',
      },
      db,
    );
    expect([...(await loadBookmarkedQuestionIds(db))]).toEqual([keepId]);

    const backup = await exportAllQuizData(db);
    expect(backup.bookmarks).toEqual([keepId]);
    const restoredDb = makeDb();
    await importAllQuizData(backup, restoredDb);
    expect([...(await loadBookmarkedQuestionIds(restoredDb))]).toEqual([
      keepId,
    ]);

    const packBase = {
      category: 'general',
      description: 'desc',
      difficulty: 'easy',
      id: 'pack-bm',
      language: 'en',
      title: 'Pack BM',
      version: 1,
    };
    await installPack(
      {
        ...packBase,
        questions: [
          { correctIndices: [0], options: ['a', 'b'], question: 'Old Q' },
        ],
      },
      db,
    );
    const oldPackRows = await db.questions
      .where('quizId')
      .equals('quiz_pack_pack-bm')
      .toArray();
    const oldPackQ = oldPackRows[0];
    expect(oldPackQ).toBeDefined();
    await toggleQuestionBookmark(oldPackQ?.id ?? '', db);
    await installPack(
      {
        ...packBase,
        questions: [
          { correctIndices: [0], options: ['c', 'd'], question: 'New Q' },
        ],
        version: 2,
      },
      db,
    );
    const idsAfterUpdate = await loadBookmarkedQuestionIds(db);
    expect(idsAfterUpdate.has(oldPackQ?.id ?? '')).toBe(false);
    expect(idsAfterUpdate.has(keepId)).toBe(true);
  });

  it('deduplicates answers, clamps invalid indices, and skips missing questions in cross-deck submit', async () => {
    const db = makeDb();
    const quiz = await createQuiz(
      {
        questions: [
          {
            correctIndices: [1],
            options: ['wrong', 'right'],
            question: 'Q1',
          },
        ],
        title: 'Cross edge',
      },
      db,
    );
    const qid = quiz.questions[0]?.id ?? '';
    const summary = await submitCrossDeckAttempt(
      'bookmarked',
      5000,
      [
        { questionId: qid, responseMs: 1000, selectedIndices: [0] },
        { questionId: qid, responseMs: 1200, selectedIndices: [1, 1, 99, -2] },
        { questionId: 'missing-q', responseMs: 500, selectedIndices: [0] },
      ],
      db,
    );
    expect(summary.totalQuestions).toBe(1);
    expect(summary.correctCount).toBe(1);
    expect(summary.accuracyPct).toBe(100);
    const rows = await db.responses.where('quizId').equals(quiz.id).toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.selectedIndices).toEqual([1]);
  });
});

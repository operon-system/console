import { parseQuizJsonQuestions } from '@operon/quiz-core';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  fetchBackupJsonFromUrl,
  normalizeBackupJsonUrl,
  validateBackupPayload,
} from '../data/backup';
import { createDexieQuizRepository } from '../data/quiz-store-port';
import { classifyStorageError, QuizDatabase } from '../db';
import { buildDraftQuestions } from '../draft-question';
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
  listInstalledPacks,
  listMistakes,
  listQuizzes,
  submitAttempt,
  updateQuiz,
} from '../quiz-repo';
import {
  buildPlaySessionStorageKey,
  findInProgressSession,
  savePlaySession,
} from '../utils/session';

let dbSeq = 0;

function makeDb(): QuizDatabase {
  dbSeq += 1;
  return new QuizDatabase(`operon-quiz-test-${Date.now()}-${dbSeq}`);
}

const SAMPLE_JSON = JSON.stringify([
  {
    correctIndices: [0],
    explanation:
      'tokio::select! polls multiple branches without spawning threads.',
    mediaContent: 'tokio::select! { _ = rx.recv() => {} }',
    mediaType: 'code',
    options: ['tokio::select!', 'std::thread::sleep', 'Box::leak'],
    points: 2,
    question: 'Which Rust primitive awaits multiple futures concurrently',
    questionType: 'single',
  },
  {
    correctIndices: [0, 1, 2],
    explanation: 'Separate folders keep sessions isolated.',
    options: ['Folder', 'Cookies', 'Device seed'],
    points: 1,
    question: 'Select all valid isolation layers',
    questionType: 'survey',
  },
]);

describe('quiz repository (Dexie / IndexedDB)', () => {
  it('parses the JSON sample and rejects non-JSON import format', async () => {
    const questions = parseQuizJsonQuestions(SAMPLE_JSON);
    expect(questions).toHaveLength(2);
    expect(questions[0]?.questionType).toBe('single');
    expect(questions[0]?.correctIndices).toEqual([0]);
    expect(questions[0]?.mediaType).toBe('code');
    expect(questions[0]?.mediaContent).toContain('tokio::select!');
    expect(questions[1]?.questionType).toBe('survey');
    expect(questions[1]?.correctIndices).toEqual([0, 1, 2]);

    await expect(
      importQuiz(
        {
          category: 'rust',
          content: 'Q,A,B',
          difficulty: 'easy',
          format: 'csv',
          title: 'Legacy CSV',
        },
        makeDb(),
      ),
    ).rejects.toThrow('Only JSON format is supported.');
  });

  it('stores an attempt, tracks mistakes, reviews them and deletes the quiz', async () => {
    const db = makeDb();
    const questions = parseQuizJsonQuestions(SAMPLE_JSON);
    const created = await createQuiz(
      {
        category: 'rust',
        description: 'Offline self test',
        difficulty: 'medium',
        questions,
        source: 'json',
        title: 'Rust Async Check',
      },
      db,
    );
    expect(created.questions).toHaveLength(2);
    const [firstQuestion, secondQuestion] = created.questions;
    if (!firstQuestion || !secondQuestion) {
      throw new Error('expected two questions');
    }

    const first = await submitAttempt(
      created.id,
      {
        answers: [
          {
            questionId: firstQuestion.id,
            responseMs: 4000,
            selectedIndices: [1],
          },
          {
            questionId: secondQuestion.id,
            responseMs: 3000,
            selectedIndices: [0],
          },
        ],
        durationMs: 12_000,
        mode: 'solo',
      },
      db,
    );
    expect(first.attempt.correctCount).toBe(1);
    expect(first.attempt.score).toBe(1);
    expect(first.attempt.maxScore).toBe(3);
    expect(first.attempt.accuracyPct).toBe(33);

    const mistakes = await listMistakes(created.id, db);
    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]?.id).toBe(firstQuestion.id);
    expect(mistakes[0]?.wrongCount).toBe(1);

    const summaries = await listQuizzes(undefined, db);
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      attemptCount: 1,
      lastScorePct: 33,
      mistakesCount: 1,
      questionCount: 2,
    });

    const second = await submitAttempt(
      created.id,
      {
        answers: [
          {
            questionId: firstQuestion.id,
            responseMs: 2500,
            selectedIndices: [0],
          },
        ],
        durationMs: 5000,
        mode: 'review_mistakes',
      },
      db,
    );
    expect(second.attempt.correctCount).toBe(1);
    expect(second.attempt.accuracyPct).toBe(100);
    expect(await listMistakes(created.id, db)).toHaveLength(0);

    const earlier = await getAttemptResult(created.id, first.attempt.id, db);
    expect(earlier?.attempt.id).toBe(first.attempt.id);
    expect(earlier?.responses).toHaveLength(2);
    expect(
      await getAttemptResult('other-quiz', first.attempt.id, db),
    ).toBeNull();

    const codeQuiz = await createQuiz(
      {
        questions: [
          {
            correctIndices: [0],
            mediaContent: 'console.log(1);',
            mediaType: 'code',
            options: ['1', '2'],
            question: 'Output?',
            trace: [{ line: 1, note: 'prints 1' }],
          },
        ],
        title: 'Code Quiz',
      },
      db,
    );
    const codeQuestion = codeQuiz.questions[0];
    if (!codeQuestion) throw new Error('missing code question');
    const codeAttempt = await submitAttempt(
      codeQuiz.id,
      {
        answers: [
          {
            questionId: codeQuestion.id,
            selectedIndices: [0],
          },
        ],
        mode: 'solo',
      },
      db,
    );
    const loadedCode = await getAttemptResult(
      codeQuiz.id,
      codeAttempt.attempt.id,
      db,
    );
    expect(loadedCode?.responses[0]).toMatchObject({
      mediaContent: 'console.log(1);',
      mediaType: 'code',
      trace: [{ line: 1, note: 'prints 1' }],
    });

    await deleteQuiz(created.id, db);
    expect(await getQuiz(created.id, db)).toBeNull();
    db.close();
  });

  it('installs a hub pack and keeps review state across a version update', async () => {
    const db = makeDb();
    const base = {
      category: 'rust',
      description: 'd',
      difficulty: 'medium',
      id: 'rust-pack',
      language: 'en',
      tags: ['rust', 'async'],
      title: 'Rust Pack',
    };
    const first = await installPack(
      {
        ...base,
        questions: [
          { correctIndices: [0], options: ['A', 'B'], question: 'Q1' },
          { correctIndices: [0], options: ['C', 'D'], question: 'Q2' },
        ],
        version: 1,
      },
      db,
    );
    expect(first.quizId).toBe('quiz_pack_rust-pack');

    const quizV1 = await getQuiz(first.quizId, db);
    const [q1, q2] = quizV1?.questions ?? [];
    if (!q1 || !q2) throw new Error('expected two questions');

    await submitAttempt(
      first.quizId,
      {
        answers: [
          { questionId: q1.id, responseMs: 100, selectedIndices: [1] },
          { questionId: q2.id, responseMs: 100, selectedIndices: [0] },
        ],
        durationMs: 1000,
        mode: 'solo',
      },
      db,
    );

    await installPack(
      {
        ...base,
        questions: [
          { correctIndices: [0], options: ['A', 'B'], question: 'Q1' },
          { correctIndices: [1], options: ['E', 'F'], question: 'Q3' },
        ],
        version: 2,
      },
      db,
    );

    const quizV2 = await getQuiz(first.quizId, db);
    expect(quizV2?.questions.map((q) => q.question)).toEqual(['Q1', 'Q3']);
    expect(quizV2?.questions[0]?.id).toBe(q1.id);
    expect(quizV2?.questions[0]?.wrongCount).toBe(1);
    expect(quizV2?.questions[1]?.wrongCount).toBe(0);
    expect(quizV2?.source).toBe('hub:rust-pack@2');
    expect(await listAttempts(first.quizId, db)).toHaveLength(1);
    const packs = await listInstalledPacks(db);
    expect(packs[0]?.version).toBe(2);
    db.close();
  });

  it('updates quiz content and rebuilds latest attempt result from Dexie', async () => {
    const db = makeDb();
    const created = await createQuiz(
      {
        category: 'general',
        description: 'v1',
        difficulty: 'easy',
        questions: [
          { correctIndices: [0], options: ['A', 'B'], question: 'Old Q?' },
        ],
        source: 'manual',
        title: 'Old Title',
      },
      db,
    );
    const updated = await updateQuiz(
      created.id,
      {
        category: 'java',
        description: 'v2',
        difficulty: 'hard',
        questions: [
          {
            correctIndices: [1],
            explanation: 'Because B',
            options: ['X', 'Y'],
            question: 'New Q?',
          },
        ],
        source: 'manual',
        title: 'New Title',
      },
      db,
    );
    expect(updated.title).toBe('New Title');
    expect(updated.questions[0]?.question).toBe('New Q?');
    const q = updated.questions[0];
    if (!q) throw new Error('missing updated question');

    await submitAttempt(
      created.id,
      {
        answers: [{ questionId: q.id, responseMs: 1200, selectedIndices: [0] }],
        durationMs: 4200,
        mode: 'solo',
      },
      db,
    );
    const latest = await getLatestAttemptResult(created.id, db);
    expect(latest).not.toBeNull();
    expect(latest?.attempt.durationMs).toBe(4200);
    expect(latest?.responses).toHaveLength(1);
    expect(latest?.responses[0]?.isCorrect).toBe(false);
    expect(latest?.responses[0]?.explanation).toBe('Because B');

    // Editing explanation keeps the exact same question id & wrongCount
    const edited = await updateQuiz(
      created.id,
      {
        category: 'java',
        description: 'v3',
        difficulty: 'hard',
        questions: [
          {
            correctIndices: [1],
            explanation: 'Updated explanation',
            id: q.id,
            options: ['X', 'Y'],
            question: 'New Q?',
          },
        ],
        source: 'manual',
        title: 'New Title',
      },
      db,
    );
    expect(edited.questions[0]?.id).toBe(q.id);
    expect(edited.questions[0]?.wrongCount).toBe(1);
    expect(edited.questions[0]?.explanation).toBe('Updated explanation');

    // Appending questions skips duplicates and tracks answered IDs
    const appended = await appendQuizQuestions(
      created.id,
      {
        content: JSON.stringify([
          { correctIndices: [1], options: ['X', 'Y'], question: 'New Q?' },
          { correctIndices: [0], options: ['1', '2'], question: 'Added Q?' },
        ]),
        format: 'json',
      },
      db,
    );
    expect(appended.addedCount).toBe(1);
    expect(appended.skippedCount).toBe(1);
    expect(appended.quiz.questions).toHaveLength(2);
    const answeredIds = await getAnsweredQuestionIds(created.id, db);
    expect(answeredIds.has(q.id)).toBe(true);

    // Full backup export/restore round-trip into a fresh database
    const backup = await exportAllQuizData(db);
    const db2 = makeDb();
    const restored = await importAllQuizData(backup, db2);
    expect(restored.quizzes).toBe(1);
    expect(restored.questions).toBe(2);
    const restoredQuiz = await getQuiz(created.id, db2);
    expect(restoredQuiz?.title).toBe('New Title');
    db.close();
    db2.close();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('deduplicates answers by questionId in submitAttempt and limits listAttempts to 30', async () => {
    const db = makeDb();
    const created = await createQuiz(
      {
        questions: [
          {
            correctIndices: [0],
            options: ['A', 'B'],
            points: 2,
            question: 'Q1',
          },
        ],
        tags: ['dup-check'],
        title: 'Dedup Quiz',
      },
      db,
    );
    const q1 = created.questions[0];
    if (!q1) throw new Error('missing q1');

    const result = await submitAttempt(
      created.id,
      {
        answers: [
          { questionId: q1.id, responseMs: 100, selectedIndices: [1] },
          { questionId: q1.id, responseMs: 200, selectedIndices: [0] },
        ],
        durationMs: 300,
        mode: 'solo',
      },
      db,
    );
    expect(result.attempt.totalQuestions).toBe(1);
    expect(result.attempt.correctCount).toBe(1);
    expect(result.attempt.score).toBe(2);
    expect(result.attempt.maxScore).toBe(2);
    expect(result.responses).toHaveLength(1);

    // Seed 35 attempts directly to confirm limit 30 newest-first
    await db.attempts.bulkPut(
      Array.from({ length: 35 }, (_, idx) => ({
        accuracyPct: idx,
        completedAt: new Date(Date.UTC(2026, 0, 1, 0, idx)).toISOString(),
        correctCount: 1,
        durationMs: 1000,
        id: `qa-bulk-${idx}`,
        maxScore: 2,
        mode: 'solo',
        quizId: created.id,
        score: 2,
        startedAt: new Date(Date.UTC(2026, 0, 1, 0, idx)).toISOString(),
        totalQuestions: 1,
      })),
    );
    const attempts = await listAttempts(created.id, db);
    expect(attempts).toHaveLength(30);
    const [firstAttempt, secondAttempt] = attempts;
    if (!firstAttempt || !secondAttempt) {
      throw new Error('expected at least two attempts');
    }
    expect(
      firstAttempt.completedAt.localeCompare(secondAttempt.completedAt),
    ).toBeGreaterThanOrEqual(0);
    db.close();
  });

  it('persists tags in importQuiz, preserves/updates logo/tags/source in updateQuiz, and clears sessions on deleteQuiz', async () => {
    const storeMap = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      clear: () => storeMap.clear(),
      getItem: (key: string) => storeMap.get(key) ?? null,
      key: (idx: number) => [...storeMap.keys()][idx] ?? null,
      get length() {
        return storeMap.size;
      },
      removeItem: (key: string) => {
        storeMap.delete(key);
      },
      setItem: (key: string, value: string) => {
        storeMap.set(key, String(value));
      },
    });

    const db = makeDb();
    const repo = createDexieQuizRepository(db);
    const imported = await importQuiz(
      {
        category: 'rust',
        content: SAMPLE_JSON,
        difficulty: 'easy',
        format: 'json',
        tags: ['Rust', 'ASYNC'],
        title: 'Tagged Import',
      },
      db,
    );
    expect(imported.tags).toEqual(['rust', 'async']);

    const updated = await repo.updateQuiz(imported.id, {
      category: 'rust',
      description: 'desc',
      difficulty: 'hard',
      logo: '/logos/rust.svg',
      questions: imported.questions,
      source: 'edited',
      tags: ['Updated'],
      title: 'Tagged Import v2',
    });
    expect(updated.logo).toBe('/logos/rust.svg');
    expect(updated.tags).toEqual(['updated']);
    expect(updated.source).toBe('edited');

    // Omitting logo/tags/source preserves existing values
    const kept = await repo.updateQuiz(imported.id, {
      category: 'rust',
      description: 'desc2',
      difficulty: 'hard',
      questions: updated.questions,
      title: 'Tagged Import v3',
    });
    expect(kept.logo).toBe('/logos/rust.svg');
    expect(kept.tags).toEqual(['updated']);
    expect(kept.source).toBe('edited');

    const sessionKey = buildPlaySessionStorageKey(imported.id, 'solo', {
      shuffle: false,
    });
    savePlaySession(sessionKey, {
      checkedMap: {},
      currentIndex: 0,
      elapsedMs: 100,
      items: kept.questions.map((question) => ({
        optionOrder: question.options.map((_, i) => i),
        question,
      })),
      responseMsMap: {},
      selectedMap: {},
      totalAvailable: kept.questions.length,
    });
    expect(findInProgressSession(imported.id)).not.toBeNull();

    await deleteQuiz(imported.id, db);
    expect(findInProgressSession(imported.id)).toBeNull();
    db.close();
  });

  it('groups listQuizzes summaries accurately across multiple quizzes', async () => {
    const db = makeDb();
    const qA = await createQuiz(
      {
        questions: [
          { correctIndices: [0], options: ['1', '2'], question: 'A1' },
          { correctIndices: [0], options: ['1', '2'], question: 'A2' },
        ],
        tags: ['alpha'],
        title: 'Quiz A',
      },
      db,
    );
    const qB = await createQuiz(
      {
        questions: [
          { correctIndices: [0], options: ['1', '2'], question: 'B1' },
        ],
        tags: ['beta'],
        title: 'Quiz B',
      },
      db,
    );
    await db.attempts.bulkPut([
      {
        accuracyPct: 50,
        completedAt: '2026-01-01T00:00:00.000Z',
        correctCount: 1,
        durationMs: 100,
        id: 'att-1',
        maxScore: 2,
        mode: 'solo',
        quizId: qA.id,
        score: 1,
        startedAt: '2026-01-01T00:00:00.000Z',
        totalQuestions: 2,
      },
      {
        accuracyPct: 100,
        completedAt: '2026-01-02T00:00:00.000Z',
        correctCount: 2,
        durationMs: 100,
        id: 'att-2',
        maxScore: 2,
        mode: 'solo',
        quizId: qA.id,
        score: 2,
        startedAt: '2026-01-02T00:00:00.000Z',
        totalQuestions: 2,
      },
    ]);
    const list = await listQuizzes(undefined, db);
    const summaryA = list.find((s) => s.id === qA.id);
    const summaryB = list.find((s) => s.id === qB.id);
    expect(summaryA).toMatchObject({
      attemptCount: 2,
      lastScorePct: 100,
      questionCount: 2,
    });
    expect(summaryB).toMatchObject({
      attemptCount: 0,
      lastScorePct: null,
      questionCount: 1,
    });
    db.close();
  });

  it('rejects malformed or unsafe backups and invalid packs', async () => {
    const db = makeDb();
    const baseQuiz = {
      category: 'general',
      createdAt: '2026-01-01T00:00:00.000Z',
      description: '',
      difficulty: 'easy',
      id: 'q-safe',
      logo: '/logos/java.svg',
      source: 'manual',
      tags: ['java'],
      title: 'Safe',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const baseQuestion = {
      correctIndices: [0],
      durationSeconds: 30,
      explanation: '',
      id: 'qq-safe',
      mediaContent: '',
      mediaType: 'none',
      options: ['A', 'B'],
      orderNo: 0,
      points: 1,
      question: 'Q?',
      questionType: 'single',
      quizId: 'q-safe',
      wrongCount: 0,
    };

    expect(() =>
      validateBackupPayload({
        questions: [baseQuestion],
        quizzes: [baseQuiz],
        version: 2,
      }),
    ).toThrow(/version/i);

    const poisoned = JSON.parse(
      '{"version":1,"quizzes":[],"questions":[],"__proto__":{"polluted":true}}',
    ) as unknown;
    expect(() => validateBackupPayload(poisoned)).toThrow(/forbidden/i);

    expect(() =>
      validateBackupPayload({
        questions: [baseQuestion],
        quizzes: [{ ...baseQuiz, logo: 'javascript:alert(1)' }],
        version: 1,
      }),
    ).toThrow(/logo/i);

    expect(() =>
      validateBackupPayload({
        questions: [
          {
            ...baseQuestion,
            mediaContent:
              'data:image/svg+xml,<svg><script>alert(1)</script></svg>',
            mediaType: 'image_data',
          },
        ],
        quizzes: [baseQuiz],
        version: 1,
      }),
    ).toThrow(/mediaContent/i);

    expect(() =>
      validateBackupPayload({
        questions: [{ ...baseQuestion, quizId: 'missing-quiz' }],
        quizzes: [baseQuiz],
        version: 1,
      }),
    ).toThrow(/quizId/i);

    expect(() =>
      validateBackupPayload({
        attempts: [
          {
            accuracyPct: 120,
            completedAt: '2026-01-01T00:00:00.000Z',
            durationMs: 1000,
            id: 'a-bad',
            maxScore: 1,
            quizId: 'q-safe',
            score: 1,
          },
        ],
        questions: [baseQuestion],
        quizzes: [baseQuiz],
        version: 1,
      }),
    ).toThrow(/accuracyPct/i);

    expect(() =>
      validateBackupPayload({
        questions: [baseQuestion],
        quizzes: [baseQuiz],
        responses: [
          {
            attemptId: 'a-1',
            id: 'r-bad',
            isCorrect: 'yes',
            questionId: baseQuestion.id,
            quizId: 'q-safe',
            responseMs: 100,
            selectedIndices: [0],
          },
        ],
        version: 1,
      }),
    ).toThrow(/isCorrect/i);

    expect(() =>
      validateBackupPayload({
        packs: [
          {
            id: 'p-bad',
            lessons: ['not-an-object'],
            quizId: 'q-safe',
            version: 1,
          },
        ],
        questions: [baseQuestion],
        quizzes: [baseQuiz],
        version: 1,
      }),
    ).toThrow(/lessons/i);

    await expect(
      installPack(
        {
          category: 'rust',
          description: 'd',
          difficulty: 'medium',
          id: 'bad-pack',
          language: 'en',
          logo: 'data:image/svg+xml,<svg onload=alert(1)></svg>',
          questions: [
            { correctIndices: [0], options: ['A', 'B'], question: 'Q1' },
          ],
          title: 'Bad Pack',
          version: 1,
        },
        db,
      ),
    ).rejects.toThrow(/logo/i);

    await expect(
      installPack(
        {
          category: 'rust',
          description: 'd',
          difficulty: 'medium',
          id: 'bad-ver',
          language: 'en',
          questions: [
            { correctIndices: [0], options: ['A', 'B'], question: 'Q1' },
          ],
          title: 'Bad Version',
          version: 0,
        },
        db,
      ),
    ).rejects.toThrow(/version/i);

    // Duplicate merge keys in existing DB pair deterministically without colliding IDs
    await db.quizzes.put({
      category: 'rust',
      createdAt: '2026-01-01T00:00:00.000Z',
      description: 'd',
      difficulty: 'medium',
      id: 'quiz_pack_dup-key',
      source: 'hub:dup-key@1',
      title: 'Dup Key',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await db.questions.bulkPut([
      {
        ...baseQuestion,
        id: 'qq-old-1',
        orderNo: 0,
        question: 'Same Q',
        quizId: 'quiz_pack_dup-key',
        wrongCount: 3,
      },
      {
        ...baseQuestion,
        id: 'qq-old-2',
        orderNo: 1,
        question: 'Same Q',
        quizId: 'quiz_pack_dup-key',
        wrongCount: 9,
      },
    ]);
    await installPack(
      {
        category: 'rust',
        description: 'd',
        difficulty: 'medium',
        id: 'dup-key',
        language: 'en',
        questions: [
          { correctIndices: [0], options: ['A', 'B'], question: 'Same Q' },
        ],
        title: 'Dup Key',
        version: 2,
      },
      db,
    );
    const merged = await getQuiz('quiz_pack_dup-key', db);
    expect(merged?.questions[0]?.id).toBe('qq-old-1');
    expect(merged?.questions[0]?.wrongCount).toBe(3);

    expect(
      classifyStorageError(new DOMException('full', 'QuotaExceededError'))
        .message,
    ).toContain('full');
    expect(
      classifyStorageError(new DOMException('blocked', 'SecurityError'))
        .message,
    ).toContain('blocked');
    db.close();
  });

  it('preserves all extended fields in buildDraftQuestions and covers all kept survey indices', () => {
    const res = buildDraftQuestions([
      {
        analogy: 'Like a mailbox',
        correctIndex: '0',
        durationSeconds: 90,
        explanation: 'Exp',
        hint: 'Check type',
        level: 'understand',
        mediaContent: 'data:image/png;base64,AAAA',
        mediaType: 'image_data',
        optionExplanations: { '0': 'Right', '2': 'Wrong C' },
        options: ['A', '', 'C'],
        points: 3,
        question: 'Image Q',
        questionType: 'single',
        topic: 'basics',
        trace: [{ line: 1, note: 'init' }],
      },
      {
        correctIndex: '0',
        explanation: '',
        mediaContent: '',
        options: ['One', '', 'Two', 'Three'],
        question: 'Survey Q',
        questionType: 'survey',
      },
    ]);
    expect(res.emptyCorrect).toEqual([]);
    expect(res.questions[0]).toMatchObject({
      analogy: 'Like a mailbox',
      durationSeconds: 90,
      hint: 'Check type',
      level: 'understand',
      mediaContent: 'data:image/png;base64,AAAA',
      mediaType: 'image_data',
      optionExplanations: { '0': 'Right', '1': 'Wrong C' },
      options: ['A', 'C'],
      points: 3,
      topic: 'basics',
      trace: [{ line: 1, note: 'init' }],
    });
    expect(res.questions[1]?.correctIndices).toEqual([0, 1, 2]);
  });

  it('normalizes GitHub blob URLs and enforces https/bounds when fetching backup JSON', async () => {
    expect(
      normalizeBackupJsonUrl(
        'https://github.com/operon-system/console/blob/quiz-backups/apps/quiz/backups/test.json',
      ),
    ).toBe(
      'https://raw.githubusercontent.com/operon-system/console/quiz-backups/apps/quiz/backups/test.json',
    );
    expect(normalizeBackupJsonUrl('https://example.com/backup.json#frag')).toBe(
      'https://example.com/backup.json',
    );
    expect(() =>
      normalizeBackupJsonUrl('http://example.com/backup.json'),
    ).toThrow(/https/i);
    expect(() => normalizeBackupJsonUrl('not a url')).toThrow(/valid/i);

    const payload = { questions: [], quizzes: [], version: 1 };
    const fetchOk = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(payload, { status: 200 }));
    await expect(
      fetchBackupJsonFromUrl(
        'https://github.com/org/repo/blob/main/backup.json',
        { fetchImpl: fetchOk },
      ),
    ).resolves.toEqual(payload);
    expect(fetchOk).toHaveBeenCalledWith(
      'https://raw.githubusercontent.com/org/repo/main/backup.json',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    const fetch404 = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('Not found', { status: 404 }));
    await expect(
      fetchBackupJsonFromUrl('https://example.com/missing.json', {
        fetchImpl: fetch404,
      }),
    ).rejects.toThrow(/404/);

    const fetchBig = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{"a":"1234567890"}', {
        headers: { 'content-length': '999' },
        status: 200,
      }),
    );
    await expect(
      fetchBackupJsonFromUrl('https://example.com/big.json', {
        fetchImpl: fetchBig,
        maxBytes: 100,
      }),
    ).rejects.toThrow(/size/i);

    const fetchBadJson = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('<html>oops</html>', { status: 200 }));
    await expect(
      fetchBackupJsonFromUrl('https://example.com/bad.json', {
        fetchImpl: fetchBadJson,
      }),
    ).rejects.toThrow(/valid JSON/i);

    const fetchTimeout = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new DOMException('aborted', 'AbortError'));
    await expect(
      fetchBackupJsonFromUrl('https://example.com/slow.json', {
        fetchImpl: fetchTimeout,
      }),
    ).rejects.toThrow(/timed out/i);
  });
});

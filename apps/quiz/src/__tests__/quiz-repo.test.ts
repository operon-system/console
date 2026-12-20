import { parseQuizCsvQuestions } from '@operon/quiz-core';

import { describe, expect, it } from 'vitest';

import { QuizDatabase } from '../db';
import {
  appendQuizQuestions,
  createQuiz,
  deleteQuiz,
  exportAllQuizData,
  getAnsweredQuestionIds,
  getLatestAttemptResult,
  getQuiz,
  importAllQuizData,
  installPack,
  listAttempts,
  listInstalledPacks,
  listMistakes,
  listQuizzes,
  submitAttempt,
  updateQuiz,
} from '../quiz-repo';

let dbSeq = 0;

function makeDb(): QuizDatabase {
  dbSeq += 1;
  return new QuizDatabase(`operon-quiz-test-${Date.now()}-${dbSeq}`);
}

const SAMPLE_CSV = [
  'Question Text,Question Type,Points,Option 1,Option 2,Option 3,Option 4,Option 5,Correct Answer,Question Media,Option Media,Resource',
  'Which Rust primitive awaits multiple futures concurrently,single answer,2,tokio::select!,std::thread::sleep,Box::leak,,,1,tokio::select! { _ = rx.recv() => {} },,tokio::select! polls multiple branches without spawning threads.',
  'Select all valid isolation layers,survey,1,Folder,Cookies,Device seed,,,1|2|3,,,Separate folders keep sessions isolated.',
].join('\n');

describe('quiz repository (Dexie / IndexedDB)', () => {
  it('parses the jovVix CSV sample', () => {
    const questions = parseQuizCsvQuestions(SAMPLE_CSV);
    expect(questions).toHaveLength(2);
    expect(questions[0]?.questionType).toBe('single');
    expect(questions[0]?.correctIndices).toEqual([0]);
    expect(questions[0]?.mediaType).toBe('code');
    expect(questions[0]?.mediaContent).toContain('tokio::select!');
    expect(questions[1]?.questionType).toBe('survey');
    expect(questions[1]?.correctIndices).toEqual([0, 1, 2]);
  });

  it('stores an attempt, tracks mistakes, reviews them and deletes the quiz', async () => {
    const db = makeDb();
    const questions = parseQuizCsvQuestions(SAMPLE_CSV);
    const created = await createQuiz(
      {
        category: 'rust',
        description: 'Offline self test',
        difficulty: 'medium',
        questions,
        source: 'csv',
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
});

import { describe, expect, it } from 'vitest';

import { QuizDatabase } from '../db';
import { parseQuizCsvQuestions } from '../quiz-logic';
import {
  createQuiz,
  deleteQuiz,
  getQuiz,
  listMistakes,
  listQuizzes,
  submitAttempt,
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
});

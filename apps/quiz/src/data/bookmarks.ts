import type { QuizQuestionRecord } from '@operon/quiz-core';

import type { QuizDatabase } from '../db';

import { notifyQuizChanged, quizDb } from '../db';

export const BOOKMARKS_META_KEY = 'quiz-bookmarks:v1';

interface BookmarksPayload {
  ids: string[];
}

function parseBookmarkIds(raw?: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Partial<BookmarksPayload>;
    if (!Array.isArray(parsed?.ids)) return [];
    const unique = new Set<string>();
    for (const id of parsed.ids) {
      if (typeof id === 'string' && id.trim()) unique.add(id);
    }
    return [...unique];
  } catch {
    return [];
  }
}

export async function loadBookmarkedQuestionIds(
  db: QuizDatabase = quizDb,
): Promise<Set<string>> {
  const row = await db.meta.get(BOOKMARKS_META_KEY);
  return new Set(parseBookmarkIds(row?.value));
}

export async function toggleQuestionBookmark(
  questionId: string,
  db: QuizDatabase = quizDb,
): Promise<boolean> {
  const trimmed = questionId.trim();
  if (!trimmed) return false;
  const added = await db.transaction('rw', db.meta, async () => {
    const row = await db.meta.get(BOOKMARKS_META_KEY);
    const ids = new Set(parseBookmarkIds(row?.value));
    let nextState = false;
    if (ids.has(trimmed)) {
      ids.delete(trimmed);
    } else {
      ids.add(trimmed);
      nextState = true;
    }
    await db.meta.put({
      key: BOOKMARKS_META_KEY,
      value: JSON.stringify({ ids: [...ids] } satisfies BookmarksPayload),
    });
    return nextState;
  });
  notifyQuizChanged();
  return added;
}

/** Removes question IDs belonging to a deleted quiz; caller must include db.meta in its transaction. */
export async function pruneBookmarksInTx(
  questionIds: readonly string[],
  db: QuizDatabase = quizDb,
): Promise<void> {
  if (questionIds.length === 0) return;
  const row = await db.meta.get(BOOKMARKS_META_KEY);
  if (!row?.value) return;
  const removeSet = new Set(questionIds);
  const current = parseBookmarkIds(row.value);
  const next = current.filter((id) => !removeSet.has(id));
  if (next.length === current.length) return;
  await db.meta.put({
    key: BOOKMARKS_META_KEY,
    value: JSON.stringify({ ids: next } satisfies BookmarksPayload),
  });
}

export async function listBookmarkedQuestions(
  db: QuizDatabase = quizDb,
): Promise<QuizQuestionRecord[]> {
  const ids = [...(await loadBookmarkedQuestionIds(db))];
  if (ids.length === 0) return [];
  const rows = await db.questions.bulkGet(ids);
  const result: QuizQuestionRecord[] = [];
  for (const row of rows) {
    if (row) result.push(row);
  }
  return result;
}

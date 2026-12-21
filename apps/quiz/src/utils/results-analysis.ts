import type { QuizResponseDetailRecord } from '@operon/quiz-core';

export interface BreakdownBucket {
  accuracyPct: number;
  avgResponseMs: number;
  correct: number;
  key: string;
  total: number;
}

export interface ResultsBreakdownStats {
  levels: BreakdownBucket[];
  topics: BreakdownBucket[];
}

interface RawBucket {
  correct: number;
  key: string;
  total: number;
  totalMs: number;
}

function finalizeBuckets(map: Map<string, RawBucket>): BreakdownBucket[] {
  return [...map.values()]
    .map((entry) => ({
      accuracyPct:
        entry.total > 0 ? Math.round((entry.correct * 100) / entry.total) : 0,
      avgResponseMs:
        entry.total > 0 ? Math.round(entry.totalMs / entry.total) : 0,
      correct: entry.correct,
      key: entry.key,
      total: entry.total,
    }))
    .toSorted(
      (a, b) =>
        a.accuracyPct - b.accuracyPct ||
        b.total - a.total ||
        a.key.localeCompare(b.key),
    );
}

function recordBucket(
  map: Map<string, RawBucket>,
  rawKey: string | undefined,
  isCorrect: boolean,
  responseMs: number,
) {
  const key = rawKey?.trim();
  if (!key) return;
  let entry = map.get(key);
  if (!entry) {
    entry = { correct: 0, key, total: 0, totalMs: 0 };
    map.set(key, entry);
  }
  entry.total += 1;
  if (isCorrect) entry.correct += 1;
  entry.totalMs += Math.max(0, responseMs);
}

/**
 * Aggregates quiz response accuracy and speed by topic and difficulty level,
 * sorted weakest-first so learners can jump directly into weak areas.
 */
export function buildBreakdownStats(
  responses: readonly QuizResponseDetailRecord[],
): ResultsBreakdownStats {
  const topics = new Map<string, RawBucket>();
  const levels = new Map<string, RawBucket>();
  for (const row of responses) {
    recordBucket(topics, row.topic, row.isCorrect, row.responseMs);
    recordBucket(levels, row.level, row.isCorrect, row.responseMs);
  }
  return {
    levels: finalizeBuckets(levels),
    topics: finalizeBuckets(topics),
  };
}

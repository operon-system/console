import type { QuizTraceNote } from '@operon/quiz-core';

export type DraftQuestionType = 'multi' | 'single' | 'survey';

export interface DraftQuestion {
  analogy?: string;
  correctIndex: string;
  correctIndices?: number[];
  durationSeconds?: number;
  explanation: string;
  hint?: string;
  id?: string;
  level?: string;
  mediaContent: string;
  mediaType?: 'code' | 'image_data' | 'none' | string;
  optionExplanations?: Record<string, string>;
  options: string[];
  points?: number;
  question: string;
  questionType?: DraftQuestionType;
  topic?: string;
  trace?: QuizTraceNote[];
}

export interface DraftQuestionInput {
  analogy?: string;
  correctIndices: number[];
  durationSeconds?: number;
  explanation: string;
  hint?: string;
  id?: string;
  level?: string;
  mediaContent: string;
  mediaType: 'code' | 'image_data' | 'none';
  optionExplanations?: Record<string, string>;
  options: string[];
  points: number;
  question: string;
  questionType: DraftQuestionType;
  topic?: string;
  trace?: QuizTraceNote[];
}

function resolveDraftMediaType(
  rawType: string | undefined,
  mediaContent: string,
): 'code' | 'image_data' | 'none' {
  if (!mediaContent) return 'none';
  const normalized = (rawType ?? '').trim().toLowerCase();
  if (normalized === 'image_data' || normalized === 'image') {
    return 'image_data';
  }
  if (normalized === 'code') return 'code';
  if (/^data:image\//i.test(mediaContent)) return 'image_data';
  return 'code';
}

/** Turns draft questions into payload questions; reports drafts whose ticked option has no text. */
export function buildDraftQuestions(drafts: DraftQuestion[]): {
  emptyCorrect: number[];
  questions: DraftQuestionInput[];
} {
  const questions: DraftQuestionInput[] = [];
  const emptyCorrect: number[] = [];
  drafts.forEach((q, idx) => {
    const question = q.question.trim();
    if (!question) return;
    const kept = q.options
      .slice(0, 5)
      .map((opt, optIdx) => ({ idx: optIdx, text: opt.trim() }))
      .filter((entry) => entry.text.length > 0);
    if (kept.length < 2) return;

    const qType: DraftQuestionType = q.questionType ?? 'single';
    let mappedCorrect: number[];
    if (qType === 'survey') {
      mappedCorrect = kept.map((_, keptIdx) => keptIdx);
    } else if (qType === 'multi') {
      const rawSet = new Set(q.correctIndices);
      mappedCorrect = kept
        .map((entry, keptIdx) => (rawSet.has(entry.idx) ? keptIdx : -1))
        .filter((i) => i !== -1);
      if (mappedCorrect.length === 0) {
        emptyCorrect.push(idx + 1);
        return;
      }
    } else {
      const selectedRawIdx = Number.parseInt(q.correctIndex, 10);
      const mappedIdx = kept.findIndex((entry) => entry.idx === selectedRawIdx);
      if (mappedIdx === -1) {
        emptyCorrect.push(idx + 1);
        return;
      }
      mappedCorrect = [mappedIdx];
    }

    const mediaContent = q.mediaContent.trim();
    const mediaType = resolveDraftMediaType(q.mediaType, mediaContent);

    let optionExplanations: Record<string, string> | undefined;
    if (q.optionExplanations) {
      const remapped: Record<string, string> = {};
      kept.forEach((entry, keptIdx) => {
        const note = q.optionExplanations?.[String(entry.idx)];
        if (note && note.trim()) {
          remapped[String(keptIdx)] = note.trim();
        }
      });
      if (Object.keys(remapped).length > 0) {
        optionExplanations = remapped;
      }
    }

    const points =
      typeof q.points === 'number' && Number.isFinite(q.points) && q.points > 0
        ? q.points
        : 1;
    const analogy = q.analogy?.trim();
    const hint = q.hint?.trim();
    const level = q.level?.trim();
    const topic = q.topic?.trim();
    const durationSeconds =
      typeof q.durationSeconds === 'number' &&
      Number.isFinite(q.durationSeconds)
        ? q.durationSeconds
        : undefined;

    questions.push({
      ...(analogy ? { analogy } : {}),
      correctIndices: mappedCorrect,
      ...(durationSeconds === undefined ? {} : { durationSeconds }),
      explanation: q.explanation.trim(),
      ...(hint ? { hint } : {}),
      ...(q.id ? { id: q.id } : {}),
      ...(level ? { level } : {}),
      mediaContent,
      mediaType,
      ...(optionExplanations ? { optionExplanations } : {}),
      options: kept.map((entry) => entry.text),
      points,
      question,
      questionType: qType,
      ...(topic ? { topic } : {}),
      ...(q.trace && q.trace.length > 0 ? { trace: [...q.trace] } : {}),
    });
  });
  return { emptyCorrect, questions };
}

export type DraftQuestionType = 'multi' | 'single' | 'survey';

export interface DraftQuestion {
  correctIndex: string;
  correctIndices?: number[];
  explanation: string;
  id?: string;
  mediaContent: string;
  options: string[];
  question: string;
  questionType?: DraftQuestionType;
}

export interface DraftQuestionInput {
  correctIndices: number[];
  explanation: string;
  id?: string;
  mediaContent: string;
  mediaType: 'code' | 'none';
  options: string[];
  points: number;
  question: string;
  questionType: DraftQuestionType;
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
      mappedCorrect = [0];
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
    questions.push({
      correctIndices: mappedCorrect,
      explanation: q.explanation.trim(),
      ...(q.id ? { id: q.id } : {}),
      mediaContent,
      mediaType: mediaContent ? 'code' : 'none',
      options: kept.map((entry) => entry.text),
      points: 1,
      question,
      questionType: qType,
    });
  });
  return { emptyCorrect, questions };
}

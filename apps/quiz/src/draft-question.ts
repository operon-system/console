import type { QuizQuestionRecord } from '@operon/sdk';

export interface DraftQuestion {
  correctIndex: string;
  explanation: string;
  mediaContent: string;
  options: [string, string, string, string];
  question: string;
}

export interface DraftQuestionInput {
  correctIndices: number[];
  explanation: string;
  mediaContent: string;
  mediaType: 'code' | 'none';
  options: string[];
  points: number;
  question: string;
  questionType: 'single';
}

export function isAnswerCorrect(
  question: Pick<QuizQuestionRecord, 'correctIndices' | 'questionType'>,
  selected: number[],
): boolean {
  if (question.questionType === 'survey') return selected.length > 0;
  const expected = [...question.correctIndices].toSorted((a, b) => a - b);
  const picked = [...selected].toSorted((a, b) => a - b);
  return (
    expected.length === picked.length &&
    expected.every((val, idx) => val === picked[idx])
  );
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
      .map((opt, optIdx) => ({ idx: optIdx, text: opt.trim() }))
      .filter((entry) => entry.text.length > 0);
    if (kept.length < 2) return;
    const selectedRawIdx = Number.parseInt(q.correctIndex, 10);
    const mappedIdx = kept.findIndex((entry) => entry.idx === selectedRawIdx);
    if (mappedIdx === -1) {
      emptyCorrect.push(idx + 1);
      return;
    }
    const mediaContent = q.mediaContent.trim();
    questions.push({
      correctIndices: [mappedIdx],
      explanation: q.explanation.trim(),
      mediaContent,
      mediaType: mediaContent ? 'code' : 'none',
      options: kept.map((entry) => entry.text),
      points: 1,
      question,
      questionType: 'single',
    });
  });
  return { emptyCorrect, questions };
}

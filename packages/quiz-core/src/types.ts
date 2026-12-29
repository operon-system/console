// Quiz & spaced-practice records stored in the browser (IndexedDB via Dexie).

export interface QuizTraceNote {
  line: number;
  note: string;
}

export interface QuizTermCard {
  analogy?: string;
  confuseWith?: string;
  definition: string;
  example?: string;
  term: string;
  topic?: string;
}

export interface QuizLesson {
  analogy?: string;
  code?: string;
  id: string;
  summary: string;
  terms?: string[];
  title: string;
  topic: string;
}

export interface QuizComparisonRow {
  a: string;
  aspect: string;
  b: string;
}

export interface QuizComparison {
  analogy?: string;
  columns: [string, string];
  id?: string;
  rows: QuizComparisonRow[];
  title: string;
}

export interface QuizQuestionRecord {
  analogy?: string;
  correctIndices: number[];
  durationSeconds: number;
  explanation: string;
  hint?: string;
  id: string;
  lastReviewedAt?: null | string;
  level?: string;
  mediaContent: string;
  mediaType: 'code' | 'image_data' | 'none' | string;
  nextReviewAt?: null | string;
  optionExplanations?: Record<string, string>;
  options: string[];
  orderNo: number;
  points: number;
  question: string;
  questionType: 'multi' | 'single' | 'survey' | string;
  quizId: string;
  topic?: string;
  trace?: QuizTraceNote[];
  wrongCount: number;
}

export interface QuizSummaryRecord {
  attemptCount: number;
  category: string;
  createdAt: string;
  description: string;
  difficulty: string;
  dueCount?: number;
  id: string;
  lastScorePct?: null | number;
  logo?: string;
  mistakesCount: number;
  questionCount: number;
  source: string;
  tags?: string[];
  title: string;
  updatedAt: string;
  workspaceId?: string;
}

export interface QuizDetailRecord {
  category: string;
  createdAt: string;
  description: string;
  difficulty: string;
  id: string;
  language?: string;
  logo?: string;
  questions: QuizQuestionRecord[];
  source: string;
  tags?: string[];
  title: string;
  updatedAt: string;
  workspaceId?: string;
}

export interface UpsertQuizQuestionInput {
  analogy?: string;
  correctIndices: number[];
  hint?: string;
  level?: 'apply' | 'recognize' | 'understand' | string;
  optionExplanations?: Record<string, string>;
  topic?: string;
  trace?: QuizTraceNote[];
  durationSeconds?: number;
  explanation?: string;
  mediaContent?: string;
  mediaType?: 'code' | 'image_data' | 'none' | string;
  options: string[];
  points?: number;
  question: string;
  questionType?: 'multi' | 'single' | 'survey' | string;
}

export interface CreateQuizRequest {
  category?: string;
  description?: string;
  difficulty?: string;
  id?: string;
  logo?: string;
  questions: UpsertQuizQuestionInput[];
  source?: string;
  tags?: string[];
  title: string;
}

export interface ImportQuizRequest {
  category?: string;
  content: string;
  description?: string;
  difficulty?: string;
  format: 'csv' | 'json';
  tags?: string[];
  title: string;
}

export interface QuizResponseInput {
  questionId: string;
  responseMs?: number;
  selectedIndices: number[];
}

export interface SubmitQuizAttemptRequest {
  answers: QuizResponseInput[];
  durationMs?: number;
  mode?: 'review_mistakes' | 'solo';
}

export interface QuizAttemptRecord {
  accuracyPct: number;
  completedAt: string;
  correctCount: number;
  durationMs: number;
  id: string;
  maxScore: number;
  mode: string;
  quizId: string;
  score: number;
  startedAt: string;
  totalQuestions: number;
  workspaceId?: string;
}

export interface QuizResponseDetailRecord {
  correctIndices: number[];
  explanation: string;
  isCorrect: boolean;
  level?: string;
  maxPoints: number;
  mediaContent?: string;
  mediaType?: 'code' | 'image_data' | 'none' | string;
  options: string[];
  pointsEarned: number;
  question: string;
  questionId: string;
  responseMs: number;
  selectedIndices: number[];
  topic?: string;
  trace?: QuizTraceNote[];
}

export interface QuizAttemptResultRecord {
  attempt: QuizAttemptRecord;
  responses: QuizResponseDetailRecord[];
}

export type NormalizedQuizQuestion = Pick<
  UpsertQuizQuestionInput,
  'analogy' | 'hint' | 'level' | 'optionExplanations' | 'topic' | 'trace'
> &
  Required<
    Omit<
      UpsertQuizQuestionInput,
      'analogy' | 'hint' | 'level' | 'optionExplanations' | 'topic' | 'trace'
    >
  >;

export interface PackValidationResult {
  errors: string[];
  questions: UpsertQuizQuestionInput[];
}

export interface NormalizedQuizPack {
  category: string;
  comparisons?: QuizComparison[];
  description: string;
  difficulty: 'easy' | 'hard' | 'medium';
  id: string;
  language: string;
  lessons?: QuizLesson[];
  logo: string;
  published: boolean | null;
  question_count: number;
  questions: NormalizedQuizQuestion[];
  slug?: string;
  tags: string[];
  terms?: QuizTermCard[];
  title: string;
}

export interface QuizPackValidationOptions {
  expectedId?: string;
  maxBytes?: number;
}

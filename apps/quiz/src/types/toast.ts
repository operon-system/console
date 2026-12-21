export interface QuizToastOptions {
  action?: {
    label: string;
    onClick: () => void;
  };
  description?: string;
  duration?: number;
}

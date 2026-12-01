export type AiToolState =
  | 'approval-requested'
  | 'approval-responded'
  | 'awaiting-input'
  | 'complete'
  | 'error'
  | 'input-available'
  | 'input-complete'
  | 'input-streaming'
  | 'output-available'
  | 'output-denied'
  | 'output-error';

export interface AiToolApproval {
  approved?: boolean;
  id: string;
  needsApproval?: boolean;
  reason?: string;
}

export interface AiTokenUsage {
  cachedInputTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  totalTokens?: number;
}

import type { UIMessage } from '@tanstack/ai';

export type {
  ChatRecallMatch,
  SkillRecord,
  SkillSummary,
  WorkspaceMemoryListResponse,
  WorkspaceMemoryRecord,
} from '@operon/kernel';

export type ChatInteractionMode = 'ask' | 'auto' | 'ops';

export type EngineProviderId =
  | 'byok-openai'
  | 'ollama'
  | 'operon-ops'
  | 'sse-gateway';

export interface ChatModelOption {
  contextWindow: number;
  description: string;
  id: string;
  model: string;
  name: string;
  provider: EngineProviderId;
  providerLogo: string;
}

export interface EngineSettings {
  apiKey: string;
  baseUrl: string;
  customModel: string;
  selectedModelId: string;
  sseUrl: string;
}

export interface SlashCommandDef {
  autoSubmit?: boolean;
  command: string;
  descriptionKey: string;
  group: 'control' | 'gateway' | 'operations';
  hint?: string;
  prompt: string;
}

export interface ChatCheckpointEntry {
  id: string;
  label: string;
  messageCount: number;
  messages: UIMessage[];
  timestamp: string;
}

export interface ChatThreadSummary {
  createdAt: string;
  id: string;
  messageCount: number;
  title: string;
  updatedAt: string;
  workspaceId?: string;
}

export interface AttachmentDraft {
  id: string;
  name: string;
  size: number;
  textPreview: string;
  type: string;
}

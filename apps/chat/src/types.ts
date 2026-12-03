import type { UIMessage } from '@tanstack/ai';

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
  group: 'control' | 'daemon' | 'operations';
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
}

export interface AttachmentDraft {
  id: string;
  name: string;
  size: number;
  textPreview: string;
  type: string;
}

export interface PlanStepView {
  description?: string;
  id: string;
  status: 'complete' | 'in_progress' | 'pending';
  title: string;
}

export interface CitationItemView {
  description?: string;
  title: string;
  url: string;
}

export interface FileTreeNodeView {
  children?: FileTreeNodeView[];
  name: string;
  path: string;
  type: 'file' | 'folder';
}

export interface ToolRichPayload {
  citations?: CitationItemView[];
  fileTree?: FileTreeNodeView[];
  kind:
    | 'browsers'
    | 'ci-logs'
    | 'daemon'
    | 'error-trace'
    | 'generic'
    | 'plan'
    | 'proxy-probe'
    | 'tasks'
    | 'workspaces';
  plan?: {
    description: string;
    steps: PlanStepView[];
    title: string;
  };
  raw?: unknown;
  stackTrace?: string;
  terminalOutput?: string;
  testSummary?: {
    durationMs?: number;
    failed: number;
    passed: number;
    skipped: number;
    suites: Array<{
      durationMs?: number;
      failed: number;
      name: string;
      passed: number;
    }>;
  };
}

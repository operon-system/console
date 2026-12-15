import type { ChatModelOption, SlashCommandDef } from '../types';

export const CHAT_MODELS: ChatModelOption[] = [
  {
    contextWindow: 128_000,
    description:
      'Built-in gateway & workspace operations engine (zero latency)',
    id: 'operon-ops-v1',
    model: 'operon-ops-v1',
    name: 'Operon Ops Copilot',
    provider: 'operon-ops',
    providerLogo: 'vercel',
  },
  {
    contextWindow: 32_768,
    description: 'Local Ollama endpoint (default http://127.0.0.1:11434/v1)',
    id: 'ollama-qwen3',
    model: 'qwen3:8b',
    name: 'Ollama (Local)',
    provider: 'ollama',
    providerLogo: 'ollama',
  },
  {
    contextWindow: 128_000,
    description: 'OpenAI-compatible endpoint with client BYOK key',
    id: 'byok-openai',
    model: 'gpt-4o-mini',
    name: 'OpenAI Compatible (BYOK)',
    provider: 'byok-openai',
    providerLogo: 'openai',
  },
  {
    contextWindow: 200_000,
    description: 'TanStack AI SSE gateway endpoint (AG-UI stream)',
    id: 'sse-gateway',
    model: 'ag-ui-stream',
    name: 'Local / Custom SSE Gateway',
    provider: 'sse-gateway',
    providerLogo: 'anthropic',
  },
];

export const SLASH_COMMANDS: SlashCommandDef[] = [
  {
    command: '/gateway',
    descriptionKey: 'chat.cmd.gateway',
    group: 'gateway',
    prompt: '/gateway',
  },
  {
    command: '/browsers',
    descriptionKey: 'chat.cmd.browsers',
    group: 'gateway',
    prompt: '/browsers',
  },
  {
    command: '/tasks',
    descriptionKey: 'chat.cmd.tasks',
    group: 'gateway',
    prompt: '/tasks',
  },
  {
    command: '/ci',
    descriptionKey: 'chat.cmd.ci',
    group: 'gateway',
    prompt: '/ci',
  },
  {
    command: '/workspaces',
    descriptionKey: 'chat.cmd.workspaces',
    group: 'operations',
    prompt: '/workspaces',
  },
  {
    autoSubmit: false,
    command: '/probe',
    descriptionKey: 'chat.cmd.probe',
    group: 'operations',
    hint: 'socks5://127.0.0.1:1080',
    prompt: '/probe socks5://127.0.0.1:1080',
  },
  {
    command: '/subagent',
    descriptionKey: 'chat.cmd.subagent',
    group: 'operations',
    prompt: '/subagent',
  },
  {
    command: '/skills',
    descriptionKey: 'chat.cmd.skills',
    group: 'operations',
    prompt: '/skills',
  },
  {
    command: '/memory',
    descriptionKey: 'chat.cmd.memory',
    group: 'operations',
    prompt: '/memory',
  },
  {
    autoSubmit: false,
    command: '/recall',
    descriptionKey: 'chat.cmd.recall',
    group: 'operations',
    hint: 'proxy-eu-04',
    prompt: '/recall ',
  },
  {
    command: '/stop-browsers',
    descriptionKey: 'chat.cmd.stopBrowsers',
    group: 'control',
    prompt: '/stop-browsers',
  },
];

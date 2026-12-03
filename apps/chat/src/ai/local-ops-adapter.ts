import type { StreamChunk, UIMessage } from '@tanstack/ai';
import type { ConnectConnectionAdapter } from '@tanstack/ai-client';

import type { EngineSettings } from '../types';

import { EventType } from '@tanstack/ai';
import { fetchServerSentEvents, stream } from '@tanstack/ai-client';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function* yieldTextChunks(
  messageId: string,
  text: string,
  signal?: AbortSignal,
): AsyncGenerator<StreamChunk> {
  yield {
    messageId,
    role: 'assistant',
    type: EventType.TEXT_MESSAGE_START,
  };
  const step = 18;
  for (let i = 0; i < text.length; i += step) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    yield {
      delta: text.slice(i, i + step),
      messageId,
      type: EventType.TEXT_MESSAGE_CONTENT,
    };
    await sleep(8, signal);
  }
  yield {
    messageId,
    type: EventType.TEXT_MESSAGE_END,
  };
}

async function* yieldReasoningChunks(
  messageId: string,
  reasoning: string,
  signal?: AbortSignal,
): AsyncGenerator<StreamChunk> {
  yield { messageId, type: EventType.REASONING_START };
  yield {
    messageId,
    role: 'reasoning',
    type: EventType.REASONING_MESSAGE_START,
  };
  const step = 28;
  for (let i = 0; i < reasoning.length; i += step) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    yield {
      delta: reasoning.slice(i, i + step),
      messageId,
      type: EventType.REASONING_MESSAGE_CONTENT,
    };
    await sleep(6, signal);
  }
  yield { messageId, type: EventType.REASONING_MESSAGE_END };
  yield { messageId, type: EventType.REASONING_END };
}

function extractLastUserText(messages: ReadonlyArray<UIMessage>): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg?.role === 'user') {
      return msg.parts
        .filter((p) => p.type === 'text')
        .map((p) => p.content)
        .join('\n')
        .trim();
    }
  }
  return '';
}

function extractPendingToolResults(messages: ReadonlyArray<UIMessage>) {
  const last = messages.at(-1);
  if (last?.role !== 'assistant') return null;

  const toolCalls = last.parts.filter((p) => p.type === 'tool-call');
  const toolResults = last.parts.filter((p) => p.type === 'tool-result');
  const textParts = last.parts.filter((p) => p.type === 'text');

  if (
    toolCalls.length > 0 &&
    toolResults.length > 0 &&
    textParts.length === 0
  ) {
    return { toolCalls, toolResults };
  }
  return null;
}

function safeParseJson(raw: string): Record<string, any> {
  try {
    return JSON.parse(raw) as Record<string, any>;
  } catch {
    return {};
  }
}

function formatToolSummary(
  toolName: string,
  content: string,
  error?: string,
): string {
  if (error) {
    return `Tool **\`${toolName}\`** failed:\n\n\`\`\`text\n${error}\n\`\`\``;
  }

  const parsed = safeParseJson(content);

  switch (toolName) {
    case 'inspect_ci_runs': {
      const files = Array.isArray(parsed.files) ? parsed.files : [];
      const running = Array.isArray(parsed.runningSuites)
        ? parsed.runningSuites
        : [];
      return [
        `### Actions & Local CI Summary`,
        `- **Runner Available**: \`${String(Boolean(parsed.runnerAvailable))}\``,
        `- **Running Suites**: ${running.length > 0 ? running.join(', ') : 'None'}`,
        `- **Archived Logs**: ${files.length} log file(s)`,
        '',
        'You can inspect live logs or trigger suites from the Actions module.',
      ].join('\n');
    }
    case 'inspect_daemon_health': {
      if (!parsed.online) {
        return [
          `### Local Daemon Offline (\`:${parsed.port ?? 8765}\`)`,
          parsed.error ? `Error: \`${String(parsed.error)}\`` : '',
          '',
          'Start your local Operon daemon to unlock browser isolation, tasks, and proxy probing:',
          '',
          '```bash\nopn daemon start\n```',
        ]
          .filter(Boolean)
          .join('\n');
      }
      const metrics = parsed.metrics ?? {};
      const memUsedGb =
        metrics.memoryTotal && metrics.memoryFree
          ? ((metrics.memoryTotal - metrics.memoryFree) / 1024 ** 3).toFixed(1)
          : '—';
      const memTotalGb = metrics.memoryTotal
        ? (metrics.memoryTotal / 1024 ** 3).toFixed(1)
        : '—';
      return [
        `### Local Daemon Healthy (\`:${parsed.port ?? 8765}\`)`,
        `- **Version**: \`${parsed.health?.version ?? 'unknown'}\``,
        `- **Active Runners**: \`${metrics.activeRunners ?? 0}\``,
        `- **CPU Usage**: \`${typeof metrics.cpuUsage === 'number' ? `${metrics.cpuUsage.toFixed(1)}%` : '—'}\``,
        `- **Memory**: \`${memUsedGb} GB / ${memTotalGb} GB\``,
      ].join('\n');
    }
    case 'launch_browser_profile': {
      return `Started browser profile \`${parsed.profileId ?? ''}\` successfully.`;
    }
    case 'list_browser_profiles': {
      const profiles = Array.isArray(parsed.profiles) ? parsed.profiles : [];
      if (profiles.length === 0) {
        return 'No browser profiles found on local daemon. Use `/browsers` or open **Browser Profiles** to create one.';
      }
      const rows = profiles
        .slice(0, 8)
        .map(
          (p: any) =>
            `- **${p.name || p.id}** (\`${p.id}\`) · status: \`${p.status ?? 'idle'}\``,
        )
        .join('\n');
      return `### Browser Profiles (${parsed.count ?? profiles.length})\n${rows}`;
    }
    case 'list_tasks': {
      const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
      if (tasks.length === 0) {
        return 'No tasks currently queued in local SQLite storage.';
      }
      const rows = tasks
        .slice(0, 8)
        .map(
          (t: any) =>
            `- **${t.title || t.id}** · status: \`${t.status ?? 'todo'}\`${t.browserName ? ` · browser: \`${t.browserName}\`` : ''}`,
        )
        .join('\n');
      return `### Isolated Tasks (${parsed.count ?? tasks.length})\n${rows}`;
    }
    case 'manage_workspaces': {
      const items = Array.isArray(parsed.items) ? parsed.items : [];
      const list = items
        .map(
          (w: any) =>
            `- **${w.name}** (\`${w.slug}\`) — plan \`${w.plan}\`${w.id === parsed.activeId ? ' **(Active)**' : ''}`,
        )
        .join('\n');
      return `### Workspaces\nActive: **${parsed.activeName || parsed.activeId}**\n\n${list}`;
    }
    case 'probe_proxy': {
      return [
        `### Proxy Probe Result`,
        `- **Target**: \`${parsed.proxy ?? ''}\``,
        '',
        '```json',
        JSON.stringify(parsed.result ?? parsed, null, 2),
        '```',
      ].join('\n');
    }
    case 'stop_all_browsers': {
      return 'All running managed Chromium sessions have been terminated.';
    }
    default: {
      return `Completed \`${toolName}\`:\n\n\`\`\`json\n${content}\n\`\`\``;
    }
  }
}

interface ResolvedIntent {
  args?: Record<string, unknown>;
  helpText?: string;
  needsApproval?: boolean;
  reasoning: string;
  toolName?: string;
  withSubagent?: boolean;
}

function normalizePromptText(prompt: string): string {
  return prompt
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036F]/g, '')
    .replaceAll('\u0111', 'd');
}

function resolveOpsIntent(prompt: string): ResolvedIntent {
  const normalized = normalizePromptText(prompt);

  if (
    normalized.startsWith('/stop-browsers') ||
    /kill\s+browsers|stop\s+all\s+browsers|dung\s+tat\s+ca\s+trinh\s+duyet/.test(
      normalized,
    )
  ) {
    return {
      args: {},
      needsApproval: true,
      reasoning:
        'Detected destructive action: terminating all running Chromium sessions requires explicit operator approval via Confirmation interrupt.',
      toolName: 'stop_all_browsers',
    };
  }

  if (
    normalized.startsWith('/subagent') ||
    /full\s+audit|kiem\s+tra\s+toan\s+dien|subagent/.test(normalized)
  ) {
    return {
      args: {},
      reasoning:
        'Delegating multi-plane diagnostic check to Diagnostics Subagent, then probing local daemon metrics on port 8765.',
      toolName: 'inspect_daemon_health',
      withSubagent: true,
    };
  }

  if (normalized.startsWith('/start-browser')) {
    const profileId = prompt.replace(/^\/start-browser\s*/i, '').trim();
    if (profileId) {
      return {
        args: { profileId },
        reasoning: `Preparing isolated launch call for browser profile "${profileId}".`,
        toolName: 'launch_browser_profile',
      };
    }
  }

  if (normalized.startsWith('/probe')) {
    const proxy = prompt.replace(/^\/probe\s*/i, '').trim();
    if (proxy) {
      return {
        args: { proxy },
        reasoning: `Routing proxy connectivity check through local daemon for "${proxy}".`,
        toolName: 'probe_proxy',
      };
    }
  }

  if (
    normalized.startsWith('/daemon') ||
    /daemon|health|trang\s+thai|metrics|cpu|8765/.test(normalized)
  ) {
    return {
      args: {},
      reasoning:
        'Checking local daemon health (/api/v1/health) and host metrics (/api/v1/system/metrics) on loopback :8765.',
      toolName: 'inspect_daemon_health',
    };
  }

  if (
    normalized.startsWith('/browsers') ||
    /browser|profile|trinh\s+duyet|ho\s+so/.test(normalized)
  ) {
    return {
      args: {},
      reasoning:
        'Querying managed anti-detect browser profiles from local daemon (/api/v1/browsers).',
      toolName: 'list_browser_profiles',
    };
  }

  if (normalized.startsWith('/tasks') || /\btask|tac\s+vu/.test(normalized)) {
    return {
      args: {},
      reasoning:
        'Loading task queue and browser bindings from local SQLite (/api/v1/tasks).',
      toolName: 'list_tasks',
    };
  }

  if (
    normalized.startsWith('/ci') ||
    normalized.startsWith('/actions') ||
    /\bci\b|logs|actions|test/.test(normalized)
  ) {
    return {
      args: {},
      reasoning:
        'Inspecting local CI run cache, archived logs, and runner availability (/api/v1/system/ci-logs).',
      toolName: 'inspect_ci_runs',
    };
  }

  if (
    normalized.startsWith('/workspace') ||
    /workspace|to\s+chuc/.test(normalized)
  ) {
    const switchToId =
      prompt.replace(/^\/workspaces?\s*/i, '').trim() || undefined;
    return {
      args: switchToId ? { switchToId } : {},
      reasoning: switchToId
        ? `Switching active workspace context to "${switchToId}".`
        : 'Listing workspaces available in active session context.',
      toolName: 'manage_workspaces',
    };
  }

  return {
    helpText: [
      '### Operon Command Copilot',
      'I can inspect and orchestrate your **Local Execution Plane** (`127.0.0.1:8765`) and **Cloud Workspace** directly inside this thread:',
      '',
      '- `/daemon` — Check daemon health, version, CPU/RAM & active runners',
      '- `/browsers` — List anti-detect browser profiles & launch sessions',
      '- `/tasks` — Inspect SQLite task assignments',
      '- `/probe socks5://127.0.0.1:1080` — Verify proxy exit IP & latency',
      '- `/ci` — Inspect Actions / Local CI suite results',
      '- `/workspaces` — List or switch active workspace',
      '- `/subagent` — Run a delegated multi-step diagnostics subagent',
      '- `/stop-browsers` — Kill all Chromium sessions *(requires approval)*',
      '',
      'Want open-ended LLM reasoning? Switch **Engine** in the toolbar to **Ollama (Local)** or **OpenAI Compatible (BYOK)**.',
    ].join('\n'),
    reasoning:
      'Preparing interactive Operon Command Copilot overview and command reference.',
  };
}

export function createOperonOpsConnection(): ConnectConnectionAdapter {
  return stream(async function* (messages, _data, signal, input) {
    const threadId = input.threadId;
    const runId = input.runId;
    const assistantMsgId = uid('msg');

    yield {
      runId,
      threadId,
      type: EventType.RUN_STARTED,
    };

    const continuation = extractPendingToolResults(
      messages as ReadonlyArray<UIMessage>,
    );

    if (continuation) {
      const summaries = continuation.toolResults.map((res) => {
        const call = continuation.toolCalls.find(
          (c) => c.id === res.toolCallId,
        );
        const text =
          typeof res.content === 'string'
            ? res.content
            : JSON.stringify(res.content);
        return formatToolSummary(
          call?.name ?? res.name ?? 'tool',
          text,
          res.error,
        );
      });
      const finalMarkdown = summaries.join('\n\n');
      yield* yieldTextChunks(assistantMsgId, finalMarkdown, signal);
      yield {
        finishReason: 'stop',
        runId,
        threadId,
        type: EventType.RUN_FINISHED,
        usage: {
          completionTokens: Math.ceil(finalMarkdown.length / 4),
          promptTokens: 120,
          totalTokens: 120 + Math.ceil(finalMarkdown.length / 4),
        },
      };
      return;
    }

    const userText = extractLastUserText(messages as ReadonlyArray<UIMessage>);
    const intent = resolveOpsIntent(userText);

    yield* yieldReasoningChunks(assistantMsgId, intent.reasoning, signal);

    if (intent.withSubagent) {
      const subId = uid('subagent');
      yield {
        description: 'Inspecting Daemon, Browser Pool, and CI Telemetry',
        name: 'Diagnostics Subagent',
        parentMessageId: assistantMsgId,
        subagentRunId: subId,
        type: EventType.SUBAGENT_STARTED,
      };
      const subMsgId = uid('sub_msg');
      yield {
        messageId: subMsgId,
        role: 'assistant',
        subagentRunId: subId,
        type: EventType.TEXT_MESSAGE_START,
      } as StreamChunk;
      yield {
        delta:
          'Scanning loopback gateway :8765, active browser sandboxes, and cached CI suites...',
        messageId: subMsgId,
        subagentRunId: subId,
        type: EventType.TEXT_MESSAGE_CONTENT,
      } as StreamChunk;
      yield {
        messageId: subMsgId,
        subagentRunId: subId,
        type: EventType.TEXT_MESSAGE_END,
      } as StreamChunk;
      await sleep(160, signal);
      yield {
        result: 'Telemetry probe dispatched to parent client tool loop.',
        subagentRunId: subId,
        type: EventType.SUBAGENT_FINISHED,
      };
    }

    if (intent.toolName) {
      const toolCallId = uid('tc');
      yield {
        parentMessageId: assistantMsgId,
        toolCallId,
        toolCallName: intent.toolName,
        type: EventType.TOOL_CALL_START,
      };
      yield {
        delta: JSON.stringify(intent.args ?? {}),
        toolCallId,
        type: EventType.TOOL_CALL_ARGS,
      };

      if (!intent.needsApproval) {
        yield {
          input: intent.args ?? {},
          toolCallId,
          type: EventType.TOOL_CALL_END,
        };
      }

      yield {
        finishReason: 'tool_calls',
        runId,
        threadId,
        type: EventType.RUN_FINISHED,
      };
      return;
    }

    const text = intent.helpText ?? '';
    yield* yieldTextChunks(assistantMsgId, text, signal);
    yield {
      finishReason: 'stop',
      runId,
      threadId,
      type: EventType.RUN_FINISHED,
      usage: {
        completionTokens: Math.ceil(text.length / 4),
        promptTokens: Math.ceil(userText.length / 4),
        totalTokens: Math.ceil((userText.length + text.length) / 4),
      },
    };
  });
}

export function createOpenAiCompatibleConnection(
  settings: EngineSettings,
  model: string,
): ConnectConnectionAdapter {
  return stream(async function* (messages, _data, signal, input) {
    const baseUrl = settings.baseUrl.replace(/\/+$/, '');
    const endpoint = `${baseUrl}/chat/completions`;
    const msgId = uid('msg');

    yield {
      runId: input.runId,
      threadId: input.threadId,
      type: EventType.RUN_STARTED,
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (settings.apiKey.trim()) {
      headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
    }

    const formattedMessages = (messages as ReadonlyArray<UIMessage>).map(
      (m) => ({
        content: m.parts
          .map((p) => {
            if (p.type === 'text') return p.content;
            if (p.type === 'tool-result') {
              return typeof p.content === 'string'
                ? p.content
                : JSON.stringify(p.content);
            }
            return '';
          })
          .filter(Boolean)
          .join('\n'),
        role: m.role === 'activity' ? 'assistant' : m.role,
      }),
    );

    const res = await fetch(endpoint, {
      body: JSON.stringify({
        messages: formattedMessages,
        model: settings.customModel.trim() || model,
        stream: true,
      }),
      headers,
      method: 'POST',
      signal,
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => res.statusText);
      yield {
        message: `HTTP ${res.status}: ${errText || 'Failed to stream response'}`,
        runId: input.runId,
        threadId: input.threadId,
        type: EventType.RUN_ERROR,
      };
      return;
    }

    yield {
      messageId: msgId,
      role: 'assistant',
      type: EventType.TEXT_MESSAGE_START,
    };

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let charCount = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              charCount += delta.length;
              yield {
                delta,
                messageId: msgId,
                type: EventType.TEXT_MESSAGE_CONTENT,
              };
            }
          } catch {
            // ignore malformed SSE partial lines
          }
        }
      }
    } finally {
      try {
        await reader.cancel();
      } catch {
        // ignore stream cancel failures on already closed streams
      }
      reader.releaseLock();
    }

    yield {
      messageId: msgId,
      type: EventType.TEXT_MESSAGE_END,
    };
    yield {
      finishReason: 'stop',
      runId: input.runId,
      threadId: input.threadId,
      type: EventType.RUN_FINISHED,
      usage: {
        completionTokens: Math.ceil(charCount / 4),
        promptTokens: 0,
        totalTokens: Math.ceil(charCount / 4),
      },
    };
  });
}

export function resolveChatConnection(
  settings: EngineSettings,
  selectedModelId: string,
  modelName: string,
  provider: string,
): ConnectConnectionAdapter {
  switch (provider) {
    case 'byok-openai':
    case 'ollama': {
      return createOpenAiCompatibleConnection(
        {
          ...settings,
          baseUrl:
            settings.baseUrl.trim() ||
            (provider === 'ollama'
              ? 'http://127.0.0.1:11434/v1'
              : 'https://api.openai.com/v1'),
        },
        modelName || selectedModelId,
      );
    }
    case 'sse-gateway': {
      return fetchServerSentEvents(settings.sseUrl.trim() || '/api/v1/chat');
    }
    default: {
      return createOperonOpsConnection();
    }
  }
}

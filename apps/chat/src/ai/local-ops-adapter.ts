import type { StreamChunk, UIMessage } from '@tanstack/ai';
import type { ConnectConnectionAdapter } from '@tanstack/ai-client';

import type { EngineSettings } from '../types';

import { EventType } from '@tanstack/ai';
import { fetchServerSentEvents, stream } from '@tanstack/ai-client';

import { formatToolSummary, resolveOpsIntent } from './local-ops-intents';
import { createOpenAiCompatibleConnection } from './openai-compatible-connection';

export { createOpenAiCompatibleConnection } from './openai-compatible-connection';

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
        description: 'Inspecting Gateway, Browser Pool, and CI Telemetry',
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

export function resolveChatConnection(
  settings: EngineSettings,
  selectedModelId: string,
  modelName: string,
  provider: string,
  getSystemContext?: () => string,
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
        getSystemContext,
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

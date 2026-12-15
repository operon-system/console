import type { UIMessage } from '@tanstack/ai';
import type { ConnectConnectionAdapter } from '@tanstack/ai-client';

import type { EngineSettings } from '../types';

import { EventType } from '@tanstack/ai';
import { stream } from '@tanstack/ai-client';

function formatMessageContent(message: UIMessage): string {
  return message.parts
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
    .join('\n');
}

function createMessageId(): string {
  return `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Connects to any OpenAI-compatible `/chat/completions` SSE endpoint (Ollama local or BYOK).
 */
export function createOpenAiCompatibleConnection(
  settings: EngineSettings,
  model: string,
  getSystemContext?: () => string,
): ConnectConnectionAdapter {
  return stream(async function* (messages, _data, signal, input) {
    const baseUrl = settings.baseUrl.replace(/\/+$/, '');
    const endpoint = `${baseUrl}/chat/completions`;
    const msgId = createMessageId();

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
        content: formatMessageContent(m),
        role: m.role === 'activity' ? 'assistant' : m.role,
      }),
    );

    const systemContext = getSystemContext?.().trim();
    const requestMessages = systemContext
      ? [{ content: systemContext, role: 'system' }, ...formattedMessages]
      : formattedMessages;

    const res = await fetch(endpoint, {
      body: JSON.stringify({
        messages: requestMessages,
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

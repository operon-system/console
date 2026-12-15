import type { AuthTokenProvider } from './client';
import type { OperonEvent, OperonSseStatus } from './types';

import { DEFAULT_GATEWAY_URL, resolveClientHeaders } from './client';

export interface SubscribeEventsOptions {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  headers?: (() => HeadersInit | Promise<HeadersInit>) | HeadersInit;
  maxReconnectDelayMs?: number;
  onEvent: (event: OperonEvent, rawEventName: string) => void;
  onStatusChange?: (status: OperonSseStatus) => void;
  reconnectDelayMs?: number;
  signal?: AbortSignal;
  token?: AuthTokenProvider;
}

function dispatchSseFrame(
  rawFrame: string,
  onEvent: SubscribeEventsOptions['onEvent'],
  onEventId: (id: string) => void,
) {
  const lines = rawFrame.split(/\r?\n/);
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('id:')) {
      const id = line.slice(3).trim();
      if (id) onEventId(id);
    } else if (line.startsWith('event:')) {
      eventName = line.slice(6).trim() || 'message';
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) return;
  const payload = dataLines.join('\n');
  try {
    const parsed = JSON.parse(payload) as OperonEvent;
    if (parsed && typeof parsed === 'object') {
      onEvent(parsed, eventName);
    }
  } catch {
    // Ignore non-JSON keepalive or malformed event payloads
  }
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Subscribe to the Operon gateway `/api/v1/events` SSE stream via standard fetch.
 * Tracks `id:` / `Last-Event-ID` across exponential backoff reconnects and works
 * in both Node.js (VS Code Extension Host) and browser contexts.
 */
export function subscribeOperonEvents(
  options: SubscribeEventsOptions,
): () => void {
  const baseUrl = (options.baseUrl || DEFAULT_GATEWAY_URL).replace(/\/+$/, '');
  const fetchFn = options.fetch ?? globalThis.fetch;
  const initialDelay = options.reconnectDelayMs ?? 1500;
  const maxDelay = options.maxReconnectDelayMs ?? 15_000;

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  let lastEventId: string | undefined;

  const stop = () => {
    controller.abort();
    options.signal?.removeEventListener('abort', onExternalAbort);
    options.onStatusChange?.('closed');
  };

  async function pumpStream() {
    let attempt = 0;

    while (!controller.signal.aborted) {
      options.onStatusChange?.('connecting');
      try {
        const headers = await resolveClientHeaders(
          options.headers,
          options.token,
          { Accept: 'text/event-stream' },
          false,
        );
        if (lastEventId && headers) {
          headers.set('Last-Event-ID', lastEventId);
        }

        const res = await fetchFn(`${baseUrl}/api/v1/events`, {
          headers,
          method: 'GET',
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error(`SSE stream failed with HTTP ${res.status}`);
        }

        attempt = 0;
        options.onStatusChange?.('open');

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            dispatchSseFrame(frame, options.onEvent, (id) => {
              lastEventId = id;
            });
          }
        }
      } catch {
        if (controller.signal.aborted) break;
      }

      if (controller.signal.aborted) break;
      options.onStatusChange?.('error');
      const delay = Math.min(
        initialDelay * 2 ** Math.min(attempt, 4),
        maxDelay,
      );
      attempt += 1;
      await waitAbortable(delay, controller.signal);
    }
  }

  void pumpStream();
  return stop;
}

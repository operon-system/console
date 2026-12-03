import type { UIMessage } from '@tanstack/ai';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createOpenAiCompatibleConnection } from '../ai/local-ops-adapter';

describe('createOpenAiCompatibleConnection stream cleanup', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('cancels and releases the stream reader lock when reading throws mid-stream', async () => {
    const releaseLock = vi.fn();
    const cancel = vi.fn(async () => {});
    const read = vi.fn(async () => {
      throw new Error('stream read aborted');
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        body: {
          getReader: () => ({ cancel, read, releaseLock }),
        },
        ok: true,
        status: 200,
      })),
    );

    const adapter = createOpenAiCompatibleConnection(
      {
        apiKey: 'k',
        baseUrl: 'http://127.0.0.1:11434/v1',
        customModel: 'qwen3:8b',
        selectedModelId: 'ollama-qwen3',
        sseUrl: '',
      },
      'qwen3:8b',
    );

    const messages: UIMessage[] = [
      { id: 'u1', parts: [{ content: 'hi', type: 'text' }], role: 'user' },
    ];

    await expect(
      (async () => {
        for await (const _chunk of adapter.connect(
          messages,
          undefined,
          new AbortController().signal,
          { runId: 'r1', threadId: 't1' },
        )) {
          // consume stream
        }
      })(),
    ).rejects.toThrow('stream read aborted');

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(releaseLock).toHaveBeenCalledTimes(1);
  });
});

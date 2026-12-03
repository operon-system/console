import type { KernelApiContext } from '../types';

import { describe, expect, it, vi } from 'vitest';

import { KernelApiError } from '../errors';
import { useProcessStream } from '../process-stream';

function createMockApi(
  fetchImpl: KernelApiContext['localDaemonFetch'],
): KernelApiContext {
  return {
    daemonPort: 8765,
    localDaemonFetch: fetchImpl,
    supabaseRequest: vi.fn(),
  };
}

describe('useProcessStream', () => {
  it('attaches to a run, streams incremental SSE lines without duplicates, and stops cleanly', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      lines: [
        {
          seq: 1,
          stream: 'stdout',
          text: 'line one',
          ts: '2026-12-01T00:00:00Z',
        },
        {
          seq: 2,
          stream: 'stderr',
          text: 'line two',
          ts: '2026-12-01T00:00:01Z',
        },
      ],
      nextSeq: 2,
      summary: {
        command: 'node scripts/local-ci.mjs core',
        exitCode: null,
        finishedAt: null,
        kind: 'ci',
        label: 'core',
        latestSeq: 2,
        lineCount: 2,
        runId: 'run-123',
        startedAt: '2026-12-01T00:00:00Z',
        status: 'running',
      },
      truncated: false,
    });

    const exited: string[] = [];
    const stream = useProcessStream(createMockApi(fetchMock), {
      batchMs: 10,
      kind: 'ci',
      onExit: (s) => exited.push(s.status),
    });

    await stream.attachRun('run-123');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/system/processes/run-123/output?afterSeq=0',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(stream.isStreaming.value).toBe(true);
    expect(stream.lines.value.map((l) => l.text)).toEqual([
      'line one',
      'line two',
    ]);

    // Duplicate seq <= 2 is ignored, while seq 3 is batched and flushed cleanly.
    stream.handleSsePayload(
      JSON.stringify({
        kind: 'ci',
        label: 'core',
        lines: [
          {
            seq: 2,
            stream: 'stderr',
            text: 'duplicate two',
            ts: '2026-12-01T00:00:01Z',
          },
          {
            seq: 3,
            stream: 'stdout',
            text: 'line three',
            ts: '2026-12-01T00:00:02Z',
          },
        ],
        runId: 'run-123',
        type: 'process_output',
      }),
    );

    await new Promise((r) => setTimeout(r, 25));
    expect(stream.fullText.value).toBe('line one\nline two\nline three');

    fetchMock.mockResolvedValueOnce({
      command: 'node scripts/local-ci.mjs core',
      exitCode: null,
      finishedAt: null,
      kind: 'ci',
      label: 'core',
      latestSeq: 3,
      lineCount: 3,
      runId: 'run-123',
      startedAt: '2026-12-01T00:00:00Z',
      status: 'cancelled',
    });

    await stream.stopProcess();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/system/processes/run-123',
      expect.objectContaining({ method: 'DELETE' }),
    );

    stream.handleSsePayload(
      JSON.stringify({
        summary: {
          command: 'node scripts/local-ci.mjs core',
          exitCode: 0,
          finishedAt: '2026-12-01T00:00:05Z',
          kind: 'ci',
          label: 'core',
          latestSeq: 3,
          lineCount: 3,
          runId: 'run-123',
          startedAt: '2026-12-01T00:00:00Z',
          status: 'succeeded',
        },
        type: 'process_exited',
      }),
    );
    expect(stream.isStreaming.value).toBe(false);
    expect(exited).toEqual(['succeeded']);
    stream.disconnect();
  });

  it('ignores 404/network unreachable in syncDelta but propagates 500 errors', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new KernelApiError('Not found', 404))
      .mockRejectedValueOnce(new KernelApiError('Internal failure', 500));

    const stream = useProcessStream(createMockApi(fetchMock));
    await expect(stream.attachRun('run-404')).resolves.toBeUndefined();
    await expect(stream.attachRun('run-500')).rejects.toThrow(
      'Internal failure',
    );
    stream.disconnect();
  });
});

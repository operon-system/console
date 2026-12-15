import type { ProcessOutputLine, ProcessSummary } from '@operon/sdk';

import type { KernelApiContext } from './types';

import { computed, ref } from 'vue';

import { createKernelGatewayClient } from './client';
import { subscribeGatewayEvents } from './gateway-events';
import { KernelApiError } from './errors';
import { isNetworkUnreachableError } from './heartbeat';

export type {
  ProcessOutputLine,
  ProcessOutputPage,
  ProcessOutputStream,
  ProcessStatus,
  ProcessSummary,
} from '@operon/sdk';

export interface ProcessStreamOptions {
  /** Micro-batch interval (ms) to throttle high-throughput stdout updates. */
  batchMs?: number;
  /** Optional filter for process kind (e.g. `'ci'`). */
  kind?: string;
  /** Optional callback fired whenever lines or status finish flushing. */
  onExit?: (summary: ProcessSummary) => void;
}

/**
 * Reusable gateway stdout/stderr streaming controller backed by `/api/v1/events`
 * SSE deltas and `/api/v1/system/processes/{runId}/output` cursor recovery.
 */
export function useProcessStream(
  api: KernelApiContext,
  options: ProcessStreamOptions = {},
) {
  const sdk = createKernelGatewayClient(api);
  const batchMs = options.batchMs ?? 60;

  const activeRunId = ref<null | string>(null);
  const summary = ref<null | ProcessSummary>(null);
  const lines = ref<ProcessOutputLine[]>([]);
  const truncated = ref(false);
  const connected = ref(false);

  const isStreaming = computed(() => summary.value?.status === 'running');
  const fullText = computed(() => lines.value.map((l) => l.text).join('\n'));

  let lastSeq = 0;
  let pending: ProcessOutputLine[] = [];
  let flushTimer: null | ReturnType<typeof setTimeout> = null;
  let unsubscribeEvents: (() => void) | null = null;
  let sawError = false;

  function flushPending() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (pending.length === 0) return;

    const batch = pending;
    pending = [];

    let changed = false;
    const next = [...lines.value];
    for (const item of batch) {
      if (item.seq > lastSeq) {
        lastSeq = item.seq;
        next.push(item);
        changed = true;
      }
    }
    if (changed) {
      lines.value = next;
    }
  }

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(flushPending, batchMs);
  }

  function appendLines(incoming: ProcessOutputLine[]) {
    if (incoming.length === 0) return;
    pending.push(...incoming);
    scheduleFlush();
  }

  async function syncDelta(runId = activeRunId.value) {
    if (!runId) return;
    try {
      const page = await sdk.system.processOutput(runId, lastSeq);
      if (activeRunId.value !== runId || !page) return;
      if (page.summary) {
        summary.value = page.summary;
        if (page.summary.status !== 'running') {
          options.onExit?.(page.summary);
        }
      }
      if (page.truncated) truncated.value = true;
      if (Array.isArray(page.lines) && page.lines.length > 0) {
        appendLines(page.lines);
        flushPending();
      }
    } catch (error) {
      // Standalone sandboxes without the Rust process endpoint rely on ci-logs fallback.
      const isMissingEndpoint =
        error instanceof KernelApiError && error.status === 404;
      if (!isMissingEndpoint && !isNetworkUnreachableError(error)) {
        throw error;
      }
    }
  }

  function handleSsePayload(rawOrPayload: Record<string, unknown> | string) {
    let payload: Record<string, unknown>;
    if (typeof rawOrPayload === 'string') {
      try {
        payload = JSON.parse(rawOrPayload) as Record<string, unknown>;
      } catch {
        return;
      }
    } else {
      payload = rawOrPayload;
    }

    const type = payload.type;
    if (type === 'process_started') {
      const nextSummary = payload.summary as ProcessSummary | undefined;
      if (
        nextSummary &&
        (!options.kind || nextSummary.kind === options.kind) &&
        (!activeRunId.value || activeRunId.value === nextSummary.runId)
      ) {
        activeRunId.value = nextSummary.runId;
        summary.value = nextSummary;
      }
      return;
    }

    if (type === 'process_output') {
      const runId = payload.runId as string | undefined;
      const incoming = payload.lines as ProcessOutputLine[] | undefined;
      if (!runId || !Array.isArray(incoming)) return;
      if (activeRunId.value && activeRunId.value !== runId) return;
      if (options.kind && payload.kind !== options.kind) return;
      appendLines(incoming);
      return;
    }

    if (type === 'process_exited') {
      const nextSummary = payload.summary as ProcessSummary | undefined;
      if (!nextSummary) return;
      if (activeRunId.value && activeRunId.value !== nextSummary.runId) return;
      flushPending();
      summary.value = nextSummary;
      options.onExit?.(nextSummary);
    }
  }

  function ensureEventSource() {
    if (unsubscribeEvents) return;
    unsubscribeEvents = subscribeGatewayEvents(api.gatewayPort, {
      onError: () => {
        connected.value = false;
        sawError = true;
      },
      onEvent: (event) => {
        handleSsePayload(event as Record<string, unknown>);
      },
      onOpen: () => {
        connected.value = true;
        if (sawError && activeRunId.value) {
          sawError = false;
          void syncDelta(activeRunId.value).catch(() => {});
        }
      },
    });
  }

  async function attachRun(runId: string) {
    if (activeRunId.value !== runId) {
      reset();
      activeRunId.value = runId;
    }
    ensureEventSource();
    await syncDelta(runId);
  }

  async function stopProcess(runId = activeRunId.value) {
    if (!runId) return null;
    const stopped = await sdk.system.stopProcess(runId);
    if (activeRunId.value === runId) {
      summary.value = stopped;
    }
    return stopped;
  }

  function reset() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    pending = [];
    lastSeq = 0;
    activeRunId.value = null;
    summary.value = null;
    lines.value = [];
    truncated.value = false;
  }

  function disconnect() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (unsubscribeEvents) {
      unsubscribeEvents();
      unsubscribeEvents = null;
    }
    connected.value = false;
    sawError = false;
  }

  return {
    activeRunId,
    attachRun,
    connected,
    disconnect,
    fullText,
    handleSsePayload,
    isStreaming,
    lines,
    reset,
    stopProcess,
    summary,
    syncDelta,
    truncated,
  };
}

import type { ProcessSummary } from './process-stream';
import type { KernelApiContext } from './types';

import { computed, onMounted, onUnmounted, ref } from 'vue';

import { getDaemonStatus, isNetworkUnreachableError } from './heartbeat';
import { useKernel } from './tokens';

export interface SystemMetricsSummary {
  activeRunners: number;
  cpuUsage: number;
  memoryFree: number;
  memoryTotal: number;
}

type BackgroundMonitor = ReturnType<typeof createBackgroundMonitor>;

const backgroundMonitors = new Map<number, BackgroundMonitor>();

function createBackgroundMonitor(api: KernelApiContext) {
  const drawerOpen = ref(false);
  const processes = ref<ProcessSummary[]>([]);
  const metrics = ref<null | SystemMetricsSummary>(null);
  const loading = ref(false);
  const killingId = ref<null | string>(null);
  const killingBrowsers = ref(false);
  const lastError = ref<null | string>(null);

  const runningProcesses = computed(() =>
    processes.value.filter((item) => item.status === 'running'),
  );
  const runningCount = computed(() => runningProcesses.value.length);
  const activeRunners = computed(() => metrics.value?.activeRunners ?? 0);
  const totalActiveCount = computed(
    () => runningCount.value + activeRunners.value,
  );

  let subscribers = 0;
  let eventSource: EventSource | null = null;

  function upsertSummary(incoming: ProcessSummary) {
    const idx = processes.value.findIndex((p) => p.runId === incoming.runId);
    if (idx === -1) {
      processes.value = [incoming, ...processes.value];
      return;
    }
    const next = [...processes.value];
    next[idx] = incoming;
    processes.value = next;
  }

  async function refresh(includeMetrics = true) {
    if (getDaemonStatus(api.daemonPort) === 'offline') {
      return;
    }
    loading.value = true;
    lastError.value = null;
    try {
      const [procList, sysMetrics] = await Promise.all([
        api.localDaemonFetch<ProcessSummary[]>('/api/v1/system/processes'),
        includeMetrics
          ? api.localDaemonFetch<SystemMetricsSummary>('/api/v1/system/metrics')
          : Promise.resolve(metrics.value),
      ]);
      processes.value = procList;
      if (sysMetrics) metrics.value = sysMetrics;
    } catch (error) {
      if (!isNetworkUnreachableError(error)) {
        lastError.value =
          error instanceof Error
            ? error.message
            : 'Failed to load daemon tasks';
      }
    } finally {
      loading.value = false;
    }
  }

  function ensureEventSource() {
    if (typeof EventSource === 'undefined' || eventSource) return;
    const source = new EventSource(
      `http://127.0.0.1:${api.daemonPort}/api/v1/events`,
    );
    source.addEventListener('message', (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as {
          summary?: ProcessSummary;
          type?: string;
        };
        if (
          (parsed.type === 'process_started' ||
            parsed.type === 'process_exited') &&
          parsed.summary
        ) {
          upsertSummary(parsed.summary);
        } else if (
          parsed.type === 'browser_online' ||
          parsed.type === 'browser_offline'
        ) {
          void refresh(true);
        }
      } catch {
        // Ignore unrelated SSE frames
      }
    });
    eventSource = source;
  }

  function disconnect() {
    if (!eventSource) return;
    eventSource.close();
    eventSource = null;
  }

  function attach() {
    subscribers += 1;
    if (subscribers === 1 && getDaemonStatus(api.daemonPort) !== 'offline') {
      ensureEventSource();
      void refresh(true);
    }
  }

  function detach() {
    subscribers = Math.max(0, subscribers - 1);
    if (subscribers === 0) {
      disconnect();
    }
  }

  function openDrawer() {
    drawerOpen.value = true;
    void refresh(true);
  }

  async function killProcess(runId: string) {
    const prevStatus = processes.value.find((p) => p.runId === runId)?.status;
    killingId.value = runId;
    lastError.value = null;
    try {
      const stopped = await api.localDaemonFetch<ProcessSummary>(
        `/api/v1/system/processes/${encodeURIComponent(runId)}`,
        { method: 'DELETE' },
      );
      if (prevStatus && prevStatus !== 'running') {
        processes.value = processes.value.filter((p) => p.runId !== runId);
      } else {
        upsertSummary(stopped);
        setTimeout(() => {
          void refresh(true);
        }, 250);
      }
      return stopped;
    } catch (error) {
      lastError.value =
        error instanceof Error ? error.message : 'Failed to kill process';
      return null;
    } finally {
      killingId.value = null;
    }
  }

  async function clearFinished() {
    loading.value = true;
    lastError.value = null;
    try {
      await api.localDaemonFetch('/api/v1/system/processes', {
        method: 'DELETE',
      });
      processes.value = processes.value.filter((p) => p.status === 'running');
      return true;
    } catch (error) {
      lastError.value =
        error instanceof Error ? error.message : 'Failed to clear processes';
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function killAllBrowsers() {
    killingBrowsers.value = true;
    lastError.value = null;
    try {
      await api.localDaemonFetch('/api/v1/browsers/sessions', {
        method: 'DELETE',
      });
      await refresh(true);
      return true;
    } catch (error) {
      lastError.value =
        error instanceof Error
          ? error.message
          : 'Failed to kill browser sessions';
      return false;
    } finally {
      killingBrowsers.value = false;
    }
  }

  return {
    activeRunners,
    attach,
    clearFinished,
    detach,
    drawerOpen,
    error: lastError,
    killAllBrowsers,
    killingBrowsers,
    killingId,
    killProcess,
    loading,
    metrics,
    openDrawer,
    processes,
    refresh,
    runningCount,
    runningProcesses,
    totalActiveCount,
  };
}

export function useBackgroundTasks(options: { autoStart?: boolean } = {}) {
  const kernel = useKernel();
  let monitor = backgroundMonitors.get(kernel.api.daemonPort);
  if (!monitor) {
    monitor = createBackgroundMonitor(kernel.api);
    backgroundMonitors.set(kernel.api.daemonPort, monitor);
  }

  if (options.autoStart !== false) {
    onMounted(() => monitor.attach());
    onUnmounted(() => monitor.detach());
  }

  return monitor;
}

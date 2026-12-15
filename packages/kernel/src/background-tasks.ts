import type { SystemMetricsResponse } from '@operon/sdk';

import type { ProcessSummary } from './process-stream';
import type { KernelApiContext } from './types';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

import { createKernelGatewayClient } from './client';
import { subscribeGatewayEvents } from './gateway-events';
import { getGatewayStatus, isNetworkUnreachableError } from './heartbeat';
import { useKernel } from './tokens';

export type SystemMetricsSummary = SystemMetricsResponse;

type BackgroundMonitor = ReturnType<typeof createBackgroundMonitor>;

const backgroundMonitors = new Map<number, BackgroundMonitor>();

function createBackgroundMonitor(api: KernelApiContext) {
  const sdk = createKernelGatewayClient(api);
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
  let unsubscribeEvents: (() => void) | null = null;
  let refreshTimer: null | ReturnType<typeof setTimeout> = null;

  function scheduleRefresh() {
    if (refreshTimer) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      void refresh(true);
    }, 250);
  }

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
    if (getGatewayStatus(api.gatewayPort) === 'unreachable') {
      return;
    }
    loading.value = true;
    lastError.value = null;
    try {
      const [procList, sysMetrics] = await Promise.all([
        sdk.system.listProcesses(),
        includeMetrics ? sdk.system.metrics() : Promise.resolve(metrics.value),
      ]);
      processes.value = procList;
      if (sysMetrics) metrics.value = sysMetrics;
    } catch (error) {
      if (!isNetworkUnreachableError(error)) {
        lastError.value =
          error instanceof Error
            ? error.message
            : 'Failed to load gateway tasks';
      }
    } finally {
      loading.value = false;
    }
  }

  function ensureEventSource() {
    if (unsubscribeEvents) return;
    unsubscribeEvents = subscribeGatewayEvents(api.gatewayPort, {
      onEvent: (parsed) => {
        if (
          (parsed.type === 'process_started' ||
            parsed.type === 'process_exited') &&
          parsed.summary
        ) {
          upsertSummary(parsed.summary as ProcessSummary);
        } else if (
          parsed.type === 'browser_running' ||
          parsed.type === 'browser_stopped'
        ) {
          scheduleRefresh();
        }
      },
    });
  }

  function disconnect() {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    if (!unsubscribeEvents) return;
    unsubscribeEvents();
    unsubscribeEvents = null;
  }

  function attach() {
    subscribers += 1;
    if (
      subscribers === 1 &&
      getGatewayStatus(api.gatewayPort) !== 'unreachable'
    ) {
      ensureEventSource();
      void refresh(true);
    }
  }

  const stopStatusWatch = watch(
    () => getGatewayStatus(api.gatewayPort),
    (status, prevStatus) => {
      if (subscribers === 0) return;
      if (status === 'unreachable') {
        disconnect();
      } else if (status === 'healthy' && prevStatus !== 'healthy') {
        ensureEventSource();
        void refresh(true);
      }
    },
  );

  function detach() {
    subscribers = Math.max(0, subscribers - 1);
    if (subscribers === 0) {
      disconnect();
      stopStatusWatch();
      backgroundMonitors.delete(api.gatewayPort);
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
      const stopped = await sdk.system.stopProcess(runId);
      if (prevStatus && prevStatus !== 'running') {
        processes.value = processes.value.filter((p) => p.runId !== runId);
      } else {
        upsertSummary(stopped);
        setTimeout(() => {
          void refresh(true);
        }, 250);
      }
      return stopped;
    } finally {
      killingId.value = null;
    }
  }

  async function clearFinished() {
    loading.value = true;
    lastError.value = null;
    try {
      await sdk.system.clearProcesses();
      processes.value = processes.value.filter((p) => p.status === 'running');
      return true;
    } finally {
      loading.value = false;
    }
  }

  async function killAllBrowsers() {
    killingBrowsers.value = true;
    lastError.value = null;
    try {
      await sdk.browsers.killAllSessions();
      await refresh(true);
      return true;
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
  let monitor = backgroundMonitors.get(kernel.api.gatewayPort);
  if (!monitor) {
    monitor = createBackgroundMonitor(kernel.api);
    backgroundMonitors.set(kernel.api.gatewayPort, monitor);
  }

  if (options.autoStart !== false) {
    onMounted(() => monitor.attach());
    onUnmounted(() => monitor.detach());
  }

  return monitor;
}

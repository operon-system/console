import { computed, onMounted, onUnmounted, ref } from 'vue';

import { useKernel } from './tokens';

export type DaemonStatus = 'checking' | 'healthy' | 'offline';

export interface DaemonHealth {
  message: string;
  status: string;
  version: string;
}

export interface DaemonInstallInfo {
  command: string;
  platform: 'unix' | 'windows';
  releasesUrl: string;
}

export function getDaemonInstallInfo(
  repo = 'operon-system/operon',
): DaemonInstallInfo {
  const isWindows =
    typeof navigator !== 'undefined' &&
    navigator.userAgent.toLowerCase().includes('windows');
  const base = `https://github.com/${repo}/releases/latest`;
  return {
    command: isWindows
      ? `irm ${base}/download/install.ps1 | iex`
      : `curl -fsSL ${base}/download/install.sh | sh`,
    platform: isWindows ? 'windows' : 'unix',
    releasesUrl: base,
  };
}

export interface DaemonHeartbeatOptions {
  /** Start polling automatically on mount (default: true) */
  autoStart?: boolean;
  /** Polling interval in milliseconds (default: 5000) */
  intervalMs?: number;
  /** Override daemon port (defaults to kernel.api.daemonPort or 8765) */
  port?: number;
  /** Per-request timeout in milliseconds (default: 2000) */
  timeoutMs?: number;
}

type DaemonMonitor = ReturnType<typeof createDaemonMonitor>;

const daemonMonitors = new Map<number, DaemonMonitor>();

function createDaemonMonitor(
  port: number,
  intervalMs: number,
  timeoutMs: number,
) {
  const status = ref<DaemonStatus>('checking');
  const health = ref<DaemonHealth | null>(null);
  const lastCheckedAt = ref<null | number>(null);
  const lastError = ref<null | string>(null);
  const retryCount = ref(0);
  const nextRetryAt = ref<null | number>(null);
  const dialogOpen = ref(false);
  const isProbing = ref(false);

  const isHealthy = computed(() => status.value === 'healthy');
  const isInitialChecking = computed(
    () => status.value === 'checking' && lastCheckedAt.value === null,
  );

  let timer: null | ReturnType<typeof setTimeout> = null;
  let activeController: AbortController | null = null;
  let subscriberCount = 0;
  let managedByExternalQuery = false;
  let externalRetryHandler: (() => Promise<boolean>) | null = null;

  function computeBackoffMs(attempt: number): number {
    return Math.min(2000 * 2 ** Math.min(Math.max(attempt - 1, 0), 3), 15_000);
  }

  function scheduleNext() {
    if (managedByExternalQuery || subscriberCount === 0) return;
    if (timer) clearTimeout(timer);
    const delay =
      status.value === 'healthy'
        ? intervalMs
        : computeBackoffMs(retryCount.value);
    nextRetryAt.value = status.value === 'healthy' ? null : Date.now() + delay;
    timer = setTimeout(() => {
      timer = null;
      void checkNow(false);
    }, delay);
  }

  async function checkNow(manual = true): Promise<boolean> {
    if (managedByExternalQuery && externalRetryHandler) {
      return externalRetryHandler();
    }
    if (manual && lastCheckedAt.value === null) {
      status.value = 'checking';
    }
    isProbing.value = true;
    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as DaemonHealth;
      if (data?.status !== 'ok') {
        throw new Error(
          `Unexpected daemon status: ${data?.status ?? 'unknown'}`,
        );
      }
      health.value = data;
      status.value = 'healthy';
      lastError.value = null;
      retryCount.value = 0;
      nextRetryAt.value = null;
      lastCheckedAt.value = Date.now();
      return true;
    } catch (error) {
      if (
        (error as Error)?.name === 'AbortError' &&
        activeController !== controller
      ) {
        return isHealthy.value;
      }
      health.value = null;
      status.value = 'offline';
      lastError.value =
        error instanceof Error ? error.message : 'Local daemon unreachable';
      retryCount.value += 1;
      lastCheckedAt.value = Date.now();
      return false;
    } finally {
      clearTimeout(timeoutId);
      if (activeController === controller) {
        activeController = null;
      }
      isProbing.value = false;
      scheduleNext();
    }
  }

  function start() {
    if (managedByExternalQuery || timer || isProbing.value) return;
    void checkNow(false);
  }

  function stop() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    nextRetryAt.value = null;
    activeController?.abort();
    activeController = null;
  }

  function setExternalDriver(
    handler: (() => Promise<boolean>) | null,
    snapshot?: {
      error?: null | string;
      health?: DaemonHealth | null;
      isProbing?: boolean;
      nextRetryAt?: null | number;
      retryCount?: number;
      status?: DaemonStatus;
    },
  ) {
    managedByExternalQuery = Boolean(handler);
    externalRetryHandler = handler;
    if (managedByExternalQuery && timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (snapshot) {
      if (snapshot.status !== undefined) status.value = snapshot.status;
      if (snapshot.health !== undefined) health.value = snapshot.health;
      if (snapshot.error !== undefined) lastError.value = snapshot.error;
      if (snapshot.retryCount !== undefined) {
        retryCount.value = snapshot.retryCount;
      }
      if (snapshot.nextRetryAt !== undefined) {
        nextRetryAt.value = snapshot.nextRetryAt;
      }
      if (snapshot.isProbing !== undefined)
        isProbing.value = snapshot.isProbing;
      if (snapshot.status === 'healthy' || snapshot.status === 'offline') {
        lastCheckedAt.value = Date.now();
      }
    }
    if (!managedByExternalQuery && subscriberCount > 0) {
      start();
    }
  }

  function openDialog() {
    dialogOpen.value = true;
  }

  function retain() {
    subscriberCount += 1;
    if (subscriberCount === 1 && !managedByExternalQuery) {
      start();
    }
  }

  function release() {
    subscriberCount = Math.max(0, subscriberCount - 1);
    if (subscriberCount === 0) {
      stop();
    }
  }

  return {
    checkNow,
    dialogOpen,
    error: lastError,
    health,
    isHealthy,
    isInitialChecking,
    isProbing,
    lastCheckedAt,
    nextRetryAt,
    openDialog,
    port,
    release,
    retain,
    retryCount,
    setExternalDriver,
    start,
    status,
    stop,
  };
}

export function isNetworkUnreachableError(err: unknown): boolean {
  let msg = '';
  if (err instanceof Error) {
    msg = err.message;
  } else if (typeof err === 'string') {
    msg = err;
  }
  return /failed to fetch|networkerror|load failed|econnrefused|aborted|unreachable/i.test(
    msg,
  );
}

/**
 * Returns the latest cached status for the device-local Operon daemon monitor on `port`.
 */
export function getDaemonStatus(port = 8765): DaemonStatus {
  return daemonMonitors.get(port)?.status.value ?? 'checking';
}

/**
 * Polls the device-local Operon daemon (`GET /api/v1/health`) on loopback
 * to determine whether the daemon is healthy and ready for UI interaction.
 * Shares a singleton monitor per daemon port so multiple UI surfaces stay in sync.
 */
export function useDaemonHeartbeat(options: DaemonHeartbeatOptions = {}) {
  const kernel = useKernel();
  const port = options.port ?? kernel.api.daemonPort ?? 8765;
  const intervalMs = options.intervalMs ?? 5000;
  const timeoutMs = options.timeoutMs ?? 2000;
  const autoStart = options.autoStart ?? true;

  let monitor = daemonMonitors.get(port);
  if (!monitor) {
    monitor = createDaemonMonitor(port, intervalMs, timeoutMs);
    daemonMonitors.set(port, monitor);
  }

  if (autoStart) {
    onMounted(() => monitor.retain());
    onUnmounted(() => monitor.release());
  }

  return {
    checkNow: monitor.checkNow,
    dialogOpen: monitor.dialogOpen,
    error: monitor.error,
    health: monitor.health,
    isHealthy: monitor.isHealthy,
    isInitialChecking: monitor.isInitialChecking,
    isProbing: monitor.isProbing,
    lastCheckedAt: monitor.lastCheckedAt,
    nextRetryAt: monitor.nextRetryAt,
    openDialog: monitor.openDialog,
    port: monitor.port,
    retryCount: monitor.retryCount,
    setExternalDriver: monitor.setExternalDriver,
    start: monitor.start,
    status: monitor.status,
    stop: monitor.stop,
  };
}

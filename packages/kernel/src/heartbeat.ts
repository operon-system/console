import type { HealthResponse } from '@operon/sdk';

import { computed, onMounted, onUnmounted, ref } from 'vue';

import { createOperonClient } from '@operon/sdk';

import { useKernel } from './tokens';

export type GatewayStatus = 'checking' | 'healthy' | 'unreachable';

export type GatewayHealth = HealthResponse;

export interface GatewayInstallInfo {
  command: string;
  platform: 'unix' | 'windows';
  releasesUrl: string;
}

export function getGatewayInstallInfo(
  repo = 'operon-system/operon',
): GatewayInstallInfo {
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

export interface GatewayHeartbeatOptions {
  /** Start polling automatically on mount (default: true) */
  autoStart?: boolean;
  /** Polling interval in milliseconds (default: 5000) */
  intervalMs?: number;
  /** Override gateway port (defaults to kernel.api.gatewayPort or 8765) */
  port?: number;
  /** Per-request timeout in milliseconds (default: 2000) */
  timeoutMs?: number;
}

type GatewayMonitor = ReturnType<typeof createGatewayMonitor>;

const gatewayMonitors = new Map<number, GatewayMonitor>();

function createGatewayMonitor(
  port: number,
  initialIntervalMs: number,
  initialTimeoutMs: number,
) {
  let intervalMs = initialIntervalMs;
  let timeoutMs = initialTimeoutMs;
  const status = ref<GatewayStatus>('checking');
  const health = ref<GatewayHealth | null>(null);
  const lastCheckedAt = ref<null | number>(null);
  const lastError = ref<null | string>(null);
  const retryCount = ref(0);
  const nextRetryAt = ref<null | number>(null);
  const isProbing = ref(false);

  const isHealthy = computed(() => status.value === 'healthy');
  const isInitialChecking = computed(
    () => status.value === 'checking' && lastCheckedAt.value === null,
  );

  let timer: null | ReturnType<typeof setTimeout> = null;
  let activeController: AbortController | null = null;
  let subscriberCount = 0;

  function configure(nextIntervalMs?: number, nextTimeoutMs?: number) {
    if (nextIntervalMs !== undefined) {
      intervalMs = nextIntervalMs;
    }
    if (nextTimeoutMs !== undefined) {
      timeoutMs = nextTimeoutMs;
    }
  }

  function computeBackoffMs(attempt: number): number {
    return Math.min(2000 * 2 ** Math.min(Math.max(attempt - 1, 0), 3), 15_000);
  }

  function scheduleNext() {
    if (subscriberCount === 0) return;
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
    if (manual && lastCheckedAt.value === null) {
      status.value = 'checking';
    }
    isProbing.value = true;
    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;
    const sdk = createOperonClient({
      baseUrl: `http://127.0.0.1:${port}`,
      timeoutMs,
    });

    try {
      const data = await sdk.health(controller.signal);
      if (data?.status !== 'ok') {
        throw new Error(
          `Unexpected gateway status: ${data?.status ?? 'unknown'}`,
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
      status.value = 'unreachable';
      lastError.value =
        error instanceof Error ? error.message : 'Local gateway unreachable';
      retryCount.value += 1;
      lastCheckedAt.value = Date.now();
      return false;
    } finally {
      if (activeController === controller) {
        activeController = null;
      }
      isProbing.value = false;
      scheduleNext();
    }
  }

  function handleWindowResume() {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'hidden'
    ) {
      return;
    }
    if (!isProbing.value && subscriberCount > 0) {
      void checkNow(false);
    }
  }

  function attachWindowListeners() {
    if (typeof window === 'undefined') return;
    window.addEventListener('focus', handleWindowResume);
    window.addEventListener('online', handleWindowResume);
  }

  function detachWindowListeners() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('focus', handleWindowResume);
    window.removeEventListener('online', handleWindowResume);
  }

  function start() {
    if (timer || isProbing.value) return;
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

  function retain() {
    subscriberCount += 1;
    if (subscriberCount === 1) {
      attachWindowListeners();
      start();
    }
  }

  function release() {
    subscriberCount = Math.max(0, subscriberCount - 1);
    if (subscriberCount === 0) {
      detachWindowListeners();
      stop();
      gatewayMonitors.delete(port);
    }
  }

  return {
    checkNow,
    configure,
    error: lastError,
    health,
    isHealthy,
    isInitialChecking,
    isProbing,
    lastCheckedAt,
    nextRetryAt,
    port,
    release,
    retain,
    retryCount,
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
 * Returns the latest cached status for the device-local Operon gateway monitor on `port`.
 */
export function getGatewayStatus(port = 8765): GatewayStatus {
  return gatewayMonitors.get(port)?.status.value ?? 'checking';
}

/**
 * Polls the device-local Operon gateway (`GET /api/v1/health`) on loopback
 * to determine whether the gateway is healthy and ready for UI interaction.
 * Shares a singleton monitor per gateway port so multiple UI surfaces stay in sync.
 */
export function useGatewayHeartbeat(options: GatewayHeartbeatOptions = {}) {
  const kernel = useKernel();
  const port = options.port ?? kernel.api.gatewayPort ?? 8765;
  const intervalMs = options.intervalMs ?? 5000;
  const timeoutMs = options.timeoutMs ?? 2000;
  const autoStart = options.autoStart ?? true;

  let monitor = gatewayMonitors.get(port);
  if (monitor) {
    monitor.configure(options.intervalMs, options.timeoutMs);
  } else {
    monitor = createGatewayMonitor(port, intervalMs, timeoutMs);
    gatewayMonitors.set(port, monitor);
  }

  if (autoStart) {
    onMounted(() => monitor.retain());
    onUnmounted(() => monitor.release());
  }

  return {
    checkNow: monitor.checkNow,
    error: monitor.error,
    health: monitor.health,
    isHealthy: monitor.isHealthy,
    isInitialChecking: monitor.isInitialChecking,
    isProbing: monitor.isProbing,
    lastCheckedAt: monitor.lastCheckedAt,
    nextRetryAt: monitor.nextRetryAt,
    port: monitor.port,
    retryCount: monitor.retryCount,
    start: monitor.start,
    status: monitor.status,
    stop: monitor.stop,
  };
}

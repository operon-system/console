import type { DaemonHealth, DaemonStatus } from '@operon/kernel';

import { onBeforeUnmount, watch } from 'vue';

import { useDaemonHeartbeat, useKernel } from '@operon/kernel';
import { createOperonClient } from '@operon/sdk';

import { useQuery } from '@tanstack/vue-query';

async function fetchDaemonHealth(
  port: number,
  timeoutMs = 2000,
): Promise<DaemonHealth> {
  const client = createOperonClient({
    baseUrl: `http://127.0.0.1:${port}`,
    timeoutMs,
  });
  const data = await client.health();
  if (data?.status !== 'ok') {
    throw new Error(`Unexpected daemon status: ${data?.status ?? 'unknown'}`);
  }
  return data;
}

export function useDaemonConnection() {
  const kernel = useKernel();
  const port = kernel.api.daemonPort ?? 8765;
  const daemon = useDaemonHeartbeat({ autoStart: false, port });
  let scheduledRetryAt: null | number = null;

  const query = useQuery<DaemonHealth, Error>({
    queryFn: () => fetchDaemonHealth(port, 2000),
    queryKey: ['operon', 'daemon', 'health', port],
    refetchInterval: (state) =>
      state.state.status === 'success' ? 8000 : false,
    refetchOnWindowFocus: true,
    retry: true,
    retryDelay: (attemptIndex) => {
      const delay = Math.min(2000 * 2 ** Math.min(attemptIndex, 3), 15_000);
      scheduledRetryAt = Date.now() + delay;
      daemon.setExternalDriver(triggerRetry, {
        nextRetryAt: scheduledRetryAt,
        retryCount: attemptIndex + 1,
        status: 'offline',
      });
      return delay;
    },
    staleTime: 3000,
  });

  async function triggerRetry(): Promise<boolean> {
    scheduledRetryAt = null;
    const result = await query.refetch();
    return Boolean(result.data?.status === 'ok' && !result.isError);
  }

  watch(
    [
      () => query.data.value,
      () => query.failureCount.value,
      () => query.failureReason.value,
      () => query.isFetching.value,
      () => query.isError.value,
    ],
    ([data, failureCount, failureReason, isFetching, isError]) => {
      let nextStatus: DaemonStatus = 'checking';
      if (data?.status === 'ok' && failureCount === 0) {
        nextStatus = 'healthy';
        scheduledRetryAt = null;
      } else if (failureCount > 0 || isError) {
        nextStatus = 'offline';
      }

      daemon.setExternalDriver(triggerRetry, {
        error:
          nextStatus === 'healthy'
            ? null
            : failureReason?.message || 'Local daemon unreachable',
        health: nextStatus === 'healthy' ? (data ?? null) : null,
        isProbing: isFetching,
        nextRetryAt: isFetching ? null : scheduledRetryAt,
        retryCount: nextStatus === 'healthy' ? 0 : failureCount,
        status: nextStatus,
      });
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    daemon.setExternalDriver(null);
  });

  return {
    daemon,
    query,
    retryNow: triggerRetry,
  };
}

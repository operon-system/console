import type { ComputedRef } from 'vue';

import type { DaemonStatus } from '@operon/kernel';

import { computed } from 'vue';

import { useBackgroundTasks, useDaemonHeartbeat } from '@operon/kernel';

import { $t } from '#/locales';

export interface RuntimeServiceStatus {
  checkedAt?: null | number;
  commandHint?: string;
  detail?: string;
  endpoint?: string;
  error?: null | string;
  id: string;
  isChecking?: boolean;
  name: string;
  onCheck?: () => Promise<unknown> | unknown;
  retryCount?: number;
  status: DaemonStatus;
  version?: null | string;
}

export interface ServiceStatusSummary {
  checkAll: () => Promise<void>;
  healthyCount: ComputedRef<number>;
  isCheckingAny: ComputedRef<boolean>;
  overallStatus: ComputedRef<DaemonStatus>;
  services: ComputedRef<RuntimeServiceStatus[]>;
  totalCount: ComputedRef<number>;
}

/**
 * Aggregates connection and health details for callable runtime services.
 */
export function useServiceStatuses(): ServiceStatusSummary {
  const daemon = useDaemonHeartbeat({ autoStart: false });
  const tasks = useBackgroundTasks({ autoStart: false });

  const services = computed<RuntimeServiceStatus[]>(() => {
    const port = daemon.port ?? 8765;
    const status = daemon.status.value;
    const metrics = tasks.metrics?.value;
    let detail: string | undefined;

    if (status === 'healthy') {
      const parts: string[] = [];
      if (metrics && metrics.memoryTotal > 0) {
        const usedGb = (metrics.memoryTotal - metrics.memoryFree) / 1024 ** 3;
        const totalGb = metrics.memoryTotal / 1024 ** 3;
        parts.push(
          `CPU ${metrics.cpuUsage.toFixed(0)}%`,
          `RAM ${usedGb.toFixed(1)}/${totalGb.toFixed(1)} GB`,
        );
      }
      parts.push(
        $t('page.backgroundTasks.browserCount', {
          count: tasks.activeRunners?.value ?? 0,
        }),
      );
      detail = parts.join(' · ');
    }

    return [
      {
        checkedAt: daemon.lastCheckedAt?.value ?? null,
        commandHint: status === 'unreachable' ? 'opn daemon start' : undefined,
        detail,
        endpoint: `127.0.0.1:${port}`,
        error: daemon.error?.value ?? null,
        id: 'local-daemon',
        isChecking: daemon.isProbing?.value ?? status === 'checking',
        name: $t('page.backgroundTasks.daemonName'),
        onCheck: () => daemon.checkNow(true),
        retryCount: daemon.retryCount?.value ?? 0,
        status,
        version: daemon.health?.value?.version ?? null,
      },
    ];
  });

  const healthyCount = computed(
    () => services.value.filter((svc) => svc.status === 'healthy').length,
  );
  const totalCount = computed(() => services.value.length);
  const isCheckingAny = computed(() =>
    services.value.some((svc) => svc.isChecking || svc.status === 'checking'),
  );
  const overallStatus = computed<DaemonStatus>(() => {
    if (services.value.some((svc) => svc.status === 'unreachable')) {
      return 'unreachable';
    }
    if (services.value.some((svc) => svc.status === 'checking')) {
      return 'checking';
    }
    return 'healthy';
  });

  async function checkAll() {
    await Promise.allSettled(services.value.map((svc) => svc.onCheck?.()));
  }

  return {
    checkAll,
    healthyCount,
    isCheckingAny,
    overallStatus,
    services,
    totalCount,
  };
}

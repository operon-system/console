import type { ComputedRef } from 'vue';

import type { GatewayStatus } from '@operon/kernel';

import { computed } from 'vue';

import { useBackgroundTasks, useGatewayHeartbeat } from '@operon/kernel';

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
  status: GatewayStatus;
  version?: null | string;
}

export interface ServiceStatusSummary {
  checkAll: () => Promise<void>;
  healthyCount: ComputedRef<number>;
  isCheckingAny: ComputedRef<boolean>;
  overallStatus: ComputedRef<GatewayStatus>;
  services: ComputedRef<RuntimeServiceStatus[]>;
  totalCount: ComputedRef<number>;
}

/**
 * Aggregates connection and health details for callable runtime services.
 */
export function useServiceStatuses(): ServiceStatusSummary {
  const gateway = useGatewayHeartbeat({ autoStart: false });
  const tasks = useBackgroundTasks({ autoStart: false });

  const services = computed<RuntimeServiceStatus[]>(() => {
    const port = gateway.port ?? 8765;
    const status = gateway.status.value;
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
        checkedAt: gateway.lastCheckedAt?.value ?? null,
        commandHint: status === 'unreachable' ? 'opn gateway start' : undefined,
        detail,
        endpoint: `127.0.0.1:${port}`,
        error: gateway.error?.value ?? null,
        id: 'local-gateway',
        isChecking: gateway.isProbing?.value ?? status === 'checking',
        name: $t('page.backgroundTasks.gatewayName'),
        onCheck: () => gateway.checkNow(true),
        retryCount: gateway.retryCount?.value ?? 0,
        status,
        version: gateway.health?.value?.version ?? null,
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
  const overallStatus = computed<GatewayStatus>(() => {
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

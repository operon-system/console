import type { DriverCapabilitySchema } from '../api/browsers';

import { computed, ref } from 'vue';

import { createKernelGatewayClient, useKernel } from '@operon/kernel';

import { useMutation, useQuery } from '@tanstack/vue-query';
import { defineStore } from 'pinia';

import { $t } from '../locales';
import { useBrowserEventsStore } from './browser-events';
import { getBrowsersQueryClient } from './query-client';

export interface DriverProgressState {
  downloadedBytes?: number;
  error?: string;
  errorCode?: string;
  percent: number;
  stage: string;
  totalBytes?: number;
}

const DRIVERS_QUERY_KEY = ['browser-drivers'] as const;

export const useBrowserDriversStore = defineStore('browsers:drivers', () => {
  const kernel = useKernel();
  const api = createKernelGatewayClient(kernel.api).browsers.drivers;
  const eventsStore = useBrowserEventsStore();
  const queryClient = getBrowsersQueryClient();

  const hasAttemptedFetch = ref(false);
  const driverProgress = ref<Record<string, DriverProgressState>>({});

  const driversQuery = useQuery(
    {
      enabled: false,
      placeholderData: (previousData) => previousData,
      queryFn: () => api.list(),
      queryKey: DRIVERS_QUERY_KEY,
      staleTime: 30_000,
    },
    queryClient,
  );

  const drivers = computed(() =>
    Array.isArray(driversQuery.data.value?.releases)
      ? driversQuery.data.value.releases
      : [],
  );
  const activeDriverVersion = computed(
    () => driversQuery.data.value?.activeVersion ?? '',
  );
  const driverSchemas = computed<Record<string, DriverCapabilitySchema>>(
    () => driversQuery.data.value?.schemas ?? {},
  );
  const hasResolved = computed(
    () => hasAttemptedFetch.value || driversQuery.data.value !== undefined,
  );
  const initialLoading = computed(() => !hasResolved.value);
  const driversLoading = computed(() => driversQuery.isFetching.value);

  function resolveDriverSchema(
    version?: null | string,
  ): DriverCapabilitySchema | null {
    const clean = version?.trim();
    if (clean && driverSchemas.value[clean]) {
      return driverSchemas.value[clean] ?? null;
    }
    if (
      activeDriverVersion.value &&
      driverSchemas.value[activeDriverVersion.value]
    ) {
      return driverSchemas.value[activeDriverVersion.value] ?? null;
    }
    return driverSchemas.value.__active__ ?? null;
  }

  function pushDriverNotification(
    severity: 'error' | 'success',
    title: string,
    body?: string,
  ) {
    if (kernel.notifications?.push) {
      void kernel.notifications.push({
        body,
        channels: severity === 'error' ? ['in-app', 'toast'] : ['in-app'],
        link: '/browsers?panel=drivers',
        severity,
        title,
      });
      return;
    }
    kernel.events.notify(severity, body ? `${title}: ${body}` : title);
  }

  async function fetchDrivers() {
    try {
      const result = await driversQuery.refetch();
      if (result.error) {
        throw result.error;
      }
      const activeDownloads = result.data?.activeDownloads ?? [];
      if (activeDownloads.length > 0) {
        const nextProgress = { ...driverProgress.value };
        for (const item of activeDownloads) {
          nextProgress[item.version] = {
            downloadedBytes: item.downloadedBytes,
            percent: item.percent,
            stage: item.stage,
            totalBytes: item.totalBytes,
          };
        }
        driverProgress.value = nextProgress;
      }
      return result.data;
    } finally {
      hasAttemptedFetch.value = true;
    }
  }

  const installMutation = useMutation(
    {
      mutationFn: (version: string) => {
        driverProgress.value = {
          ...driverProgress.value,
          [version]: {
            downloadedBytes: 0,
            percent: 5,
            stage: 'downloading',
            totalBytes: 0,
          },
        };
        return api.install(version);
      },
    },
    queryClient,
  );

  const useMutationOp = useMutation(
    {
      mutationFn: (version: string) => api.use(version),
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: DRIVERS_QUERY_KEY });
        await driversQuery.refetch();
      },
    },
    queryClient,
  );

  const uninstallMutation = useMutation(
    {
      mutationFn: (version: string) => api.uninstall(version),
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: DRIVERS_QUERY_KEY });
        await driversQuery.refetch();
      },
    },
    queryClient,
  );

  function resolveTargetDownloadVersion(
    profileRuntimeVersion?: null | string,
  ): string {
    const clean = profileRuntimeVersion?.trim();
    if (clean && clean !== '__active__') {
      return clean;
    }
    return activeDriverVersion.value || 'lts';
  }

  function applyProgressEvent(data: {
    downloadedBytes?: number;
    error?: string;
    errorCode?: string;
    percent?: number;
    stage?: string;
    totalBytes?: number;
    version: string;
  }) {
    const stage = String(data.stage ?? 'downloading');
    const prev = driverProgress.value[data.version];
    driverProgress.value = {
      ...driverProgress.value,
      [data.version]: {
        downloadedBytes:
          typeof data.downloadedBytes === 'number'
            ? data.downloadedBytes
            : prev?.downloadedBytes,
        error: data.error,
        errorCode: data.errorCode,
        percent: Number(data.percent ?? 0),
        stage,
        totalBytes:
          typeof data.totalBytes === 'number'
            ? data.totalBytes
            : prev?.totalBytes,
      },
    };

    if (stage === 'ready' && prev?.stage !== 'ready') {
      pushDriverNotification(
        'success',
        $t('browsers.driver_installed_msg', {
          version: data.version,
        }),
      );
      void queryClient
        .invalidateQueries({ queryKey: DRIVERS_QUERY_KEY })
        .then(() => driversQuery.refetch());
    } else if (stage === 'error' && prev?.stage !== 'error') {
      pushDriverNotification(
        'error',
        $t('browsers.driver_download_failed', {
          version: data.version,
        }),
        data.error || $t('browsers.browser_action_failed'),
      );
    } else if (stage === 'canceled' && prev?.stage !== 'canceled') {
      pushDriverNotification(
        'error',
        $t('browsers.driver_canceled_msg'),
        `Driver v${data.version}`,
      );
    }
  }

  eventsStore.onGatewayEvent((data) => {
    if (data?.type === 'driver_download_progress' && data?.version) {
      const version = String(data.version);
      const prevStage = driverProgress.value[version]?.stage;
      applyProgressEvent({ ...data, version });
      if (
        data.stage === 'ready' ||
        data.stage === 'error' ||
        prevStage !== data.stage
      ) {
        let severity: 'error' | 'info' | 'success' = 'info';
        if (data.stage === 'error') severity = 'error';
        else if (data.stage === 'ready') severity = 'success';
        eventsStore.recordLiveEvent({
          action: String(data.stage ?? 'downloading'),
          category: 'driver',
          message:
            data.stage === 'error'
              ? $t('browsers.sse_driver_failed', {
                  error: data.error || 'error',
                  version,
                })
              : $t('browsers.sse_driver_progress', {
                  percent: Number(data.percent ?? 0),
                  stage: String(data.stage ?? ''),
                  version,
                }),
          severity,
          targetId: version,
          type: 'driver_download_progress',
        });
      }
    } else if (
      data?.type === 'driver_changed' ||
      data?.type === 'settings_updated'
    ) {
      if (data.type === 'driver_changed') {
        eventsStore.recordLiveEvent({
          action: String(data.action ?? 'updated'),
          category: 'driver',
          message: $t('browsers.sse_driver_changed', {
            action: String(data.action ?? 'updated'),
            version: String(data.version ?? ''),
          }).trim(),
          severity: 'info',
          targetId: data.version ? String(data.version) : undefined,
          type: 'driver_changed',
        });
      }
      void fetchDrivers().catch(() => {});
    }
  });

  return {
    activeDriverVersion,
    applyProgressEvent,
    cancelDownload: (version: string) => api.cancel(version),
    driverProgress,
    driverSchemas,
    drivers,
    driversLoading,
    fetchDrivers,
    hasResolved,
    initialLoading,
    installDriver: (version: string) => installMutation.mutateAsync(version),
    pushDriverNotification,
    resolveDriverSchema,
    resolveTargetDownloadVersion,
    uninstallDriver: (version: string) =>
      uninstallMutation.mutateAsync(version),
    useDriver: (version: string) => useMutationOp.mutateAsync(version),
  };
});

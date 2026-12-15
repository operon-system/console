import type { CreatePoolProxyInput, PoolProxyRecord } from '../api/proxies';

import { computed, ref, watch } from 'vue';

import { createKernelGatewayClient, useKernel } from '@operon/kernel';

import { useQuery } from '@tanstack/vue-query';
import { defineStore } from 'pinia';

import { $t } from '../locales';
import { useBrowserEventsStore } from './browser-events';
import { getBrowsersQueryClient } from './query-client';

export const useProxiesStore = defineStore('browsers:proxies', () => {
  const kernel = useKernel();
  const api = createKernelGatewayClient(kernel.api).proxies;
  const eventsStore = useBrowserEventsStore();
  const queryClient = getBrowsersQueryClient();

  const hasAttemptedFetch = ref(false);
  const mutatingIds = ref<string[]>([]);
  const activeWorkspaceId = computed(() => kernel.workspace.activeId || '');

  const proxiesQuery = useQuery(
    {
      enabled: false,
      placeholderData: (previousData) => previousData,
      queryFn: async () => {
        const rows = await api.list({
          workspaceId: activeWorkspaceId.value || undefined,
        });
        return Array.isArray(rows) ? rows : [];
      },
      queryKey: computed(() => ['proxies', activeWorkspaceId.value] as const),
      staleTime: 15_000,
    },
    queryClient,
  );

  const items = computed<PoolProxyRecord[]>(
    () => proxiesQuery.data.value ?? [],
  );
  const hasResolved = computed(
    () => hasAttemptedFetch.value || proxiesQuery.data.value !== undefined,
  );
  const initialLoading = computed(() => !hasResolved.value);
  const loading = computed(() => proxiesQuery.isFetching.value);

  async function fetchProxies() {
    try {
      const res = await proxiesQuery.refetch();
      return res.data ?? items.value;
    } finally {
      hasAttemptedFetch.value = true;
    }
  }

  watch(activeWorkspaceId, () => {
    if (hasAttemptedFetch.value) {
      void fetchProxies().catch(() => {});
    }
  });

  function setMutating(id: string, on: boolean) {
    mutatingIds.value = on
      ? [...mutatingIds.value.filter((x) => x !== id), id]
      : mutatingIds.value.filter((x) => x !== id);
  }

  async function createProxy(input: CreatePoolProxyInput) {
    const created = await api.create({
      ...input,
      workspaceId: input.workspaceId || activeWorkspaceId.value,
    });
    await fetchProxies();
    return created;
  }

  async function batchImport(rawLines: string, defaultProtocol = 'socks5') {
    const res = await api.batchImport({
      defaultProtocol,
      rawLines,
      workspaceId: activeWorkspaceId.value,
    });
    await fetchProxies();
    return res;
  }

  async function probeProxy(id: string) {
    setMutating(id, true);
    try {
      const updated = await api.probe(id);
      queryClient.setQueryData<PoolProxyRecord[]>(
        ['proxies', activeWorkspaceId.value],
        (prev) => (prev ?? []).map((p) => (p.id === id ? updated : p)),
      );
      return updated;
    } finally {
      setMutating(id, false);
    }
  }

  async function removeProxy(id: string) {
    setMutating(id, true);
    try {
      await api.remove(id);
      queryClient.setQueryData<PoolProxyRecord[]>(
        ['proxies', activeWorkspaceId.value],
        (prev) => (prev ?? []).filter((p) => p.id !== id),
      );
    } finally {
      setMutating(id, false);
    }
  }

  eventsStore.onGatewayEvent((data) => {
    if (data?.type === 'proxy_changed') {
      eventsStore.recordLiveEvent({
        action: data.action ? String(data.action) : undefined,
        category: 'system',
        message: $t('browsers.sse_proxy_changed', {
          action: String(data.action || 'updated'),
        }),
        severity: 'info',
        targetId: data.id,
        type: 'proxy_changed',
        workspaceId:
          typeof data.workspaceId === 'string' ? data.workspaceId : undefined,
      });
      void fetchProxies().catch(() => {});
    }
  });

  return {
    activeWorkspaceId,
    batchImport,
    createProxy,
    fetchProxies,
    hasResolved,
    initialLoading,
    isMutating: (id: string) => mutatingIds.value.includes(id),
    items,
    loading,
    probeProxy,
    removeProxy,
  };
});

import type { CreatePoolProxyInput, PoolProxyRecord } from '../api/proxies';

import { computed, ref, watch } from 'vue';

import { useKernel } from '@operon/kernel';

import { useQuery } from '@tanstack/vue-query';
import { defineStore } from 'pinia';

import { createProxyApi } from '../api/proxies';
import { getBrowsersQueryClient } from './query-client';

export const useProxiesStore = defineStore('browsers:proxies', () => {
  const kernel = useKernel();
  const api = createProxyApi(kernel.api);
  const queryClient = getBrowsersQueryClient();

  const mutatingIds = ref<string[]>([]);
  const activeWorkspaceId = computed(
    () => kernel.workspace.activeId || 'local-default',
  );

  const proxiesQuery = useQuery(
    {
      enabled: false,
      queryFn: async () => {
        const rows = await api.list({
          workspaceId: activeWorkspaceId.value,
        });
        return Array.isArray(rows) ? rows : [];
      },
      queryKey: computed(() => ['proxies', activeWorkspaceId.value] as const),
    },
    queryClient,
  );

  const items = computed<PoolProxyRecord[]>(
    () => proxiesQuery.data.value ?? [],
  );
  const loading = computed(() => proxiesQuery.isFetching.value);

  async function fetchProxies() {
    const res = await proxiesQuery.refetch();
    return res.data ?? items.value;
  }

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
    const res = await api.batchImport(
      rawLines,
      activeWorkspaceId.value,
      defaultProtocol,
    );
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

  watch(activeWorkspaceId, () => {
    void fetchProxies().catch(() => {});
  });

  return {
    batchImport,
    createProxy,
    fetchProxies,
    isMutating: (id: string) => mutatingIds.value.includes(id),
    items,
    loading,
    probeProxy,
    removeProxy,
  };
});

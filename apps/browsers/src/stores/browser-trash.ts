import type { BrowserProfileRecord } from '../api/browsers';

import { computed, ref } from 'vue';

import { createKernelGatewayClient, useKernel } from '@operon/kernel';

import { defineStore } from 'pinia';

import { getBrowsersQueryClient } from './query-client';

/**
 * Owns soft-deleted browser profile recovery and permanent purge operations.
 */
export const useBrowserTrashStore = defineStore('browsers:trash', () => {
  const kernel = useKernel();
  const api = createKernelGatewayClient(kernel.api).browsers;
  const queryClient = getBrowsersQueryClient();

  const activeWorkspaceId = computed(() => kernel.workspace.activeId || '');
  const trashedItems = ref<BrowserProfileRecord[]>([]);
  const hasResolved = ref(false);
  const trashLoading = ref(false);
  const initialLoading = computed(
    () => !hasResolved.value && trashedItems.value.length === 0,
  );
  const mutatingIds = ref<string[]>([]);

  function setMutating(id: string, active: boolean) {
    mutatingIds.value = active
      ? [...mutatingIds.value.filter((item) => item !== id), id]
      : mutatingIds.value.filter((item) => item !== id);
  }

  async function fetchTrash(scope: 'all' | 'workspace' = 'workspace') {
    trashLoading.value = true;
    try {
      const list = await api.listTrash({
        scope,
        workspaceId:
          scope === 'workspace'
            ? activeWorkspaceId.value || undefined
            : undefined,
      });
      trashedItems.value = Array.isArray(list) ? list : [];
      return trashedItems.value;
    } finally {
      hasResolved.value = true;
      trashLoading.value = false;
    }
  }

  async function restoreProfile(id: string) {
    setMutating(id, true);
    try {
      const restored = await api.restore(id);
      trashedItems.value = trashedItems.value.filter((b) => b.id !== id);
      await queryClient.invalidateQueries({ queryKey: ['browsers'] });
      await queryClient.refetchQueries({ queryKey: ['browsers'] });
      return restored;
    } finally {
      setMutating(id, false);
    }
  }

  async function purgeProfile(id: string) {
    setMutating(id, true);
    try {
      const res = await api.remove(id, true, true);
      trashedItems.value = trashedItems.value.filter((b) => b.id !== id);
      await queryClient.invalidateQueries({ queryKey: ['browsers'] });
      return res;
    } finally {
      setMutating(id, false);
    }
  }

  function evictTrashed(id: string) {
    trashedItems.value = trashedItems.value.filter((b) => b.id !== id);
  }

  return {
    activeWorkspaceId,
    evictTrashed,
    fetchTrash,
    hasResolved,
    initialLoading,
    isMutating: (id: string) => mutatingIds.value.includes(id),
    purgeProfile,
    restoreProfile,
    trashLoading,
    trashedItems,
  };
});

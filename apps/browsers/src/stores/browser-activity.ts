import type { BrowserActivityLog } from '../api/browsers';

import { computed, ref, watch } from 'vue';

import { createKernelGatewayClient, useKernel } from '@operon/kernel';

import { defineStore } from 'pinia';

import { getBrowsersQueryClient } from './query-client';

/**
 * Owns profile-level and workspace-level browser activity logs independently of profile CRUD.
 */
export const useBrowserActivityStore = defineStore('browsers:activity', () => {
  const kernel = useKernel();
  const api = createKernelGatewayClient(kernel.api).browsers;
  const queryClient = getBrowsersQueryClient();

  const activeWorkspaceId = computed(() => kernel.workspace.activeId || '');
  const activityLogs = ref<BrowserActivityLog[]>([]);
  const activityLoading = ref(false);
  const workspaceActivityLogs = ref<BrowserActivityLog[]>([]);
  const hasResolvedWorkspace = ref(false);
  const workspaceActivityLoading = ref(false);
  const workspaceInitialLoading = computed(
    () =>
      !hasResolvedWorkspace.value && workspaceActivityLogs.value.length === 0,
  );

  async function fetchBrowserActivity(id: string, limit = 50) {
    activityLoading.value = true;
    try {
      const res = await api.listActivity(id, limit);
      activityLogs.value = Array.isArray(res?.items) ? res.items : [];
      return activityLogs.value;
    } catch {
      activityLogs.value = [];
      return [];
    } finally {
      activityLoading.value = false;
    }
  }

  async function clearBrowserActivity(id: string) {
    const res = await api.clearActivity(id);
    if (res?.success) {
      activityLogs.value = [];
      workspaceActivityLogs.value = workspaceActivityLogs.value.filter(
        (entry) => entry.browserId !== id,
      );
      await queryClient.invalidateQueries({ queryKey: ['browsers'] });
    }
    return res;
  }

  async function fetchWorkspaceActivity(limit = 500) {
    workspaceActivityLoading.value = true;
    try {
      const wsId = activeWorkspaceId.value || undefined;
      const res = await api.listWorkspaceActivity({
        limit,
        workspaceId: wsId,
      });
      workspaceActivityLogs.value = Array.isArray(res?.items) ? res.items : [];
      return workspaceActivityLogs.value;
    } catch {
      workspaceActivityLogs.value = [];
      return [];
    } finally {
      hasResolvedWorkspace.value = true;
      workspaceActivityLoading.value = false;
    }
  }

  async function deleteActivityLogs(ids: number[]) {
    if (ids.length === 0) return { deleted: 0, success: true };
    const res = await api.batchDeleteActivity({ ids });
    if (res?.success) {
      const removedSet = new Set(ids);
      workspaceActivityLogs.value = workspaceActivityLogs.value.filter(
        (entry) => !removedSet.has(entry.id),
      );
      activityLogs.value = activityLogs.value.filter(
        (entry) => !removedSet.has(entry.id),
      );
      await queryClient.invalidateQueries({ queryKey: ['browsers'] });
    }
    return res;
  }

  async function clearWorkspaceActivity(browserId?: string) {
    const wsId = activeWorkspaceId.value || undefined;
    const res = await api.clearWorkspaceActivity(
      browserId ? { browserId } : { workspaceId: wsId },
    );
    if (res?.success) {
      if (browserId) {
        workspaceActivityLogs.value = workspaceActivityLogs.value.filter(
          (entry) => entry.browserId !== browserId,
        );
        activityLogs.value = activityLogs.value.filter(
          (entry) => entry.browserId !== browserId,
        );
      } else {
        workspaceActivityLogs.value = [];
        activityLogs.value = [];
      }
      await queryClient.invalidateQueries({ queryKey: ['browsers'] });
    }
    return res;
  }

  watch(activeWorkspaceId, () => {
    workspaceActivityLogs.value = [];
  });

  return {
    activeWorkspaceId,
    activityLoading,
    activityLogs,
    clearBrowserActivity,
    clearWorkspaceActivity,
    deleteActivityLogs,
    fetchBrowserActivity,
    fetchWorkspaceActivity,
    workspaceActivityLoading,
    workspaceActivityLogs,
    workspaceInitialLoading,
  };
});

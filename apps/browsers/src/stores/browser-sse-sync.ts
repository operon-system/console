import type { QueryClient } from '@tanstack/vue-query';

import type { ComputedRef, Ref } from 'vue';

import type { BrowserProfileRecord, BrowserSyncStatus } from '../api/browsers';
import type { useBrowserEventsStore } from './browser-events';

import { $t } from '../locales';

export function patchBrowserRunningStateFromSse(options: {
  browsersQueryKey: ComputedRef<readonly unknown[]>;
  data: Record<string, any>;
  detailTarget: Ref<BrowserProfileRecord | null>;
  queryClient: QueryClient;
}) {
  const { browsersQueryKey, data, detailTarget, queryClient } = options;

  if (data.type === 'browser_stopped' && data.all) {
    queryClient.setQueryData<BrowserProfileRecord[]>(
      browsersQueryKey.value,
      (prev) => {
        if (
          !prev ||
          !prev.some(
            (b) =>
              b.isRunning ||
              b.debuggingPort !== null ||
              b.pid !== null ||
              b.wsUrl !== null,
          )
        ) {
          return prev;
        }
        return prev.map((b) => ({
          ...b,
          debuggingPort: null,
          isRunning: false,
          pid: null,
          wsUrl: null,
        }));
      },
    );
    if (detailTarget.value?.isRunning) {
      detailTarget.value = {
        ...detailTarget.value,
        debuggingPort: null,
        isRunning: false,
        pid: null,
        wsUrl: null,
      };
    }
    return;
  }

  const targetId = typeof data.id === 'string' ? data.id : '';
  if (!targetId) return;
  const isRunning = data.type === 'browser_running';
  const patch: Partial<BrowserProfileRecord> = isRunning
    ? {
        isRunning: true,
        ...(typeof data.pid === 'number' ? { pid: data.pid } : {}),
        ...(typeof data.debuggingPort === 'number'
          ? { debuggingPort: data.debuggingPort }
          : {}),
        ...(typeof data.wsUrl === 'string' ? { wsUrl: data.wsUrl } : {}),
      }
    : {
        debuggingPort: null,
        isRunning: false,
        pid: null,
        wsUrl: null,
      };

  queryClient.setQueryData<BrowserProfileRecord[]>(
    browsersQueryKey.value,
    (prev) => {
      if (!prev) return prev;
      const idx = prev.findIndex((b) => b.id === targetId);
      if (idx === -1) return prev;
      const existing = prev[idx];
      if (!existing) return prev;
      const nextPid = 'pid' in patch ? patch.pid : existing.pid;
      const nextPort =
        'debuggingPort' in patch ? patch.debuggingPort : existing.debuggingPort;
      const nextWs = 'wsUrl' in patch ? patch.wsUrl : existing.wsUrl;
      if (
        existing.isRunning === patch.isRunning &&
        (existing.pid ?? null) === (nextPid ?? null) &&
        (existing.debuggingPort ?? null) === (nextPort ?? null) &&
        (existing.wsUrl ?? null) === (nextWs ?? null)
      ) {
        return prev;
      }
      const copy = [...prev];
      copy[idx] = { ...existing, ...patch };
      return copy;
    },
  );
  if (detailTarget.value?.id === targetId) {
    detailTarget.value = { ...detailTarget.value, ...patch };
  }
}

export function attachBrowserGatewayEventSync(options: {
  browsersQueryKey: ComputedRef<readonly unknown[]>;
  detailTarget: Ref<BrowserProfileRecord | null>;
  eventsStore: ReturnType<typeof useBrowserEventsStore>;
  items: ComputedRef<BrowserProfileRecord[]>;
  queryClient: QueryClient;
  scheduleSilentRefresh: () => void;
  syncState: Ref<BrowserSyncStatus>;
}) {
  const {
    browsersQueryKey,
    detailTarget,
    eventsStore,
    items,
    queryClient,
    scheduleSilentRefresh,
    syncState,
  } = options;

  function resolveProfileWorkspaceId(id?: string): string | undefined {
    if (!id) return undefined;
    return items.value.find((b) => b.id === id)?.workspaceId;
  }

  function resolveProfileLabel(id?: string): string {
    if (!id) return 'gateway';
    return items.value.find((b) => b.id === id)?.name || id;
  }

  function patchRunning(data: Record<string, any>) {
    patchBrowserRunningStateFromSse({
      browsersQueryKey,
      data,
      detailTarget,
      queryClient,
    });
  }

  eventsStore.onGatewayEvent((data) => {
    if (!data?.type) return;

    if (data.type === 'browser_running') {
      const targetWs =
        typeof data.workspaceId === 'string'
          ? data.workspaceId
          : resolveProfileWorkspaceId(data.id);
      patchRunning(data);
      const label = resolveProfileLabel(data.id);
      const portSuffix = data.debuggingPort ? ` · :${data.debuggingPort}` : '';
      eventsStore.recordLiveEvent({
        action: 'running',
        category: 'session',
        message: $t('browsers.sse_browser_running', {
          label,
          port: portSuffix,
        }),
        severity: 'success',
        targetId: data.id,
        type: 'browser_running',
        workspaceId: targetWs,
      });
      scheduleSilentRefresh();
      return;
    }

    if (data.type === 'browser_stopped') {
      const targetWs =
        typeof data.workspaceId === 'string'
          ? data.workspaceId
          : resolveProfileWorkspaceId(data.id);
      patchRunning(data);
      const label = data.all
        ? $t('browsers.sse_all_sessions')
        : resolveProfileLabel(data.id);
      eventsStore.recordLiveEvent({
        action: 'stopped',
        category: 'session',
        message: $t('browsers.sse_browser_stopped', { label }),
        severity: 'warning',
        targetId: data.id,
        type: 'browser_stopped',
        workspaceId: targetWs,
      });
      scheduleSilentRefresh();
      return;
    }

    if (
      data.type === 'browser_changed' ||
      data.type === 'settings_updated' ||
      data.type === 'workspace_switched'
    ) {
      let message = $t('browsers.sse_browser_changed', {
        action: String(data.action || 'updated'),
        label: resolveProfileLabel(data.id),
      });
      if (data.type === 'workspace_switched') {
        message = $t('browsers.sse_workspace_switched');
      } else if (data.type === 'settings_updated') {
        message = $t('browsers.sse_settings_updated');
      }
      const targetWs =
        typeof data.workspaceId === 'string'
          ? data.workspaceId
          : resolveProfileWorkspaceId(data.id);
      eventsStore.recordLiveEvent({
        action: data.action ? String(data.action) : undefined,
        category: data.type === 'browser_changed' ? 'session' : 'system',
        message,
        severity: 'info',
        targetId: data.id,
        type: String(data.type),
        workspaceId: targetWs,
      });
      scheduleSilentRefresh();
      return;
    }

    if (data.type === 'proxy_changed') {
      scheduleSilentRefresh();
      return;
    }

    if (data.type === 'browser_sync_updated') {
      syncState.value = {
        ...syncState.value,
        active: Boolean(data.active),
        masterId: typeof data.masterId === 'string' ? data.masterId : null,
        multiTabWarning:
          typeof data.multiTabWarning === 'string'
            ? data.multiTabWarning
            : null,
        slaveIds: Array.isArray(data.slaveIds) ? data.slaveIds.map(String) : [],
        tabMode: typeof data.tabMode === 'string' ? data.tabMode : 'single_tab',
      };
    }
  });

  return { patchRunningStateFromSse: patchRunning };
}

import type {
  BatchCreateBrowsersInput,
  BrowserActivityLog,
  BrowserPresetItem,
  BrowserProfileRecord,
  CloneBrowserInput,
  CreateBrowserInput,
  ImportCookiesInput,
  PatchBrowserPatch,
  ProbeProxyResult,
  StartSessionInput,
} from '../api/browsers';

import { computed, ref, watch } from 'vue';

import {
  createKernelDaemonClient,
  subscribeDaemonEvents,
  useKernel,
} from '@operon/kernel';

import { useMutation, useQuery } from '@tanstack/vue-query';
import { defineStore } from 'pinia';

import { $t } from '../locales';
import { useBrowserDriversStore } from './browser-drivers';
import { useProxiesStore } from './proxies';
import { getBrowsersQueryClient } from './query-client';

export type ScopeMode = 'all' | 'workspace';

export type BrowserSseStatus = 'connecting' | 'error' | 'open';

export interface BrowserSseEvent {
  action?: string;
  category: 'driver' | 'session' | 'system';
  id: string;
  message: string;
  severity: 'error' | 'info' | 'success' | 'warning';
  targetId?: string;
  timestamp: string;
  type: string;
  workspaceId?: string;
}

const MAX_SSE_EVENTS = 100;

export const useBrowsersStore = defineStore('browsers:profiles', () => {
  const kernel = useKernel();
  const api = createKernelDaemonClient(kernel.api).browsers;
  const driversStore = useBrowserDriversStore();
  const proxiesStore = useProxiesStore();
  const queryClient = getBrowsersQueryClient();

  const detailTarget = ref<BrowserProfileRecord | null>(null);
  const detailLoading = ref(false);
  const activityLogs = ref<BrowserActivityLog[]>([]);
  const activityLoading = ref(false);
  const workspaceActivityLogs = ref<BrowserActivityLog[]>([]);
  const workspaceActivityLoading = ref(false);
  const silentRefreshing = ref(false);
  const presets = ref<BrowserPresetItem[]>([]);
  const trashedItems = ref<BrowserProfileRecord[]>([]);
  const trashLoading = ref(false);

  const scopeMode = ref<ScopeMode>('workspace');
  const mutatingIds = ref<string[]>([]);
  const queuedIds = ref<string[]>([]);
  const sseStatus = ref<BrowserSseStatus>('connecting');
  const lastEventAt = ref<null | string>(null);
  const liveEvents = ref<BrowserSseEvent[]>([]);
  const killingAll = ref(false);

  let unsubscribeSse: (() => void) | null = null;
  let refreshTimer: null | ReturnType<typeof setTimeout> = null;
  let sseSeq = 0;

  const activeWorkspaceId = computed(() => kernel.workspace.activeId || '');

  const browsersQueryKey = computed(
    () =>
      [
        'browsers',
        scopeMode.value,
        scopeMode.value === 'workspace' ? activeWorkspaceId.value : 'all',
      ] as const,
  );

  const browsersQuery = useQuery(
    {
      enabled: false,
      queryFn: async () => {
        const list = await api.list({
          scope: scopeMode.value,
          workspaceId:
            scopeMode.value === 'workspace' && activeWorkspaceId.value
              ? activeWorkspaceId.value
              : undefined,
        });
        return Array.isArray(list) ? list : [];
      },
      queryKey: browsersQueryKey,
    },
    queryClient,
  );

  const items = computed<BrowserProfileRecord[]>(
    () => browsersQuery.data.value ?? [],
  );
  const loading = computed(
    () => !silentRefreshing.value && browsersQuery.isFetching.value,
  );
  const error = computed<null | string>(() => {
    const err = browsersQuery.error.value;
    return err
      ? (err as Error).message || 'Failed to load browser profiles'
      : null;
  });

  const stats = computed(() => {
    const total = items.value.length;
    const running = items.value.filter((b) => b.isRunning).length;
    const proxied = items.value.filter((b) => Boolean(b.proxy?.trim())).length;
    const direct = total - proxied;
    return {
      direct,
      proxied,
      running,
      total,
    };
  });

  function setMutating(id: string, active: boolean) {
    if (active) {
      if (!mutatingIds.value.includes(id)) {
        mutatingIds.value = [...mutatingIds.value, id];
      }
    } else {
      mutatingIds.value = mutatingIds.value.filter((item) => item !== id);
    }
  }

  function isMutating(id: string): boolean {
    return mutatingIds.value.includes(id);
  }

  function isQueued(id: string): boolean {
    return queuedIds.value.includes(id);
  }

  function cancelLaunchQueue() {
    queuedIds.value = [];
  }

  function syncDetail(list: BrowserProfileRecord[]) {
    if (detailTarget.value) {
      const refreshed = list.find((b) => b.id === detailTarget.value?.id);
      if (refreshed) {
        detailTarget.value = { ...detailTarget.value, ...refreshed };
      }
    }
  }

  async function fetchBrowsers(silent = false) {
    if (silent) {
      silentRefreshing.value = true;
    }
    try {
      const res = await browsersQuery.refetch();
      const list = res.data ?? items.value;
      syncDetail(list);
      return list;
    } finally {
      silentRefreshing.value = false;
    }
  }

  async function inspectBrowser(id: string) {
    detailLoading.value = true;
    try {
      const detail = await queryClient.fetchQuery({
        queryFn: () => api.detail(id),
        queryKey: ['browser-detail', id],
        staleTime: 5000,
      });
      detailTarget.value = detail;
      return detail;
    } finally {
      detailLoading.value = false;
    }
  }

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
      await fetchBrowsers(true);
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
      await fetchBrowsers(true);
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
        if (detailTarget.value?.id === browserId) {
          activityLogs.value = [];
        }
      } else {
        workspaceActivityLogs.value = [];
        activityLogs.value = [];
      }
      await fetchBrowsers(true);
    }
    return res;
  }

  async function withRowMutation<T>(
    id: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    setMutating(id, true);
    try {
      return await fn();
    } finally {
      setMutating(id, false);
    }
  }

  /**
   * Create several profiles without refetching the list after each one.
   *
   * `createMutation` invalidates and refetches the whole list on every success,
   * so calling it in a loop costs N full round-trips and N table re-renders.
   * This runs the requests sequentially (the daemon writes to SQLite, so
   * parallel writes would contend) and refreshes the list exactly once at the
   * end. Progress is reported per item so the UI can stay responsive.
   */
  async function createProfilesBatch(
    input: BatchCreateBrowsersInput,
    onProgress?: (done: number, total: number) => void,
  ): Promise<{ created: BrowserProfileRecord[]; failed: number }> {
    try {
      const res = await api.batchCreate({
        ...input,
        workspaceId: input.workspaceId || activeWorkspaceId.value,
      });
      const created = res.created ?? [];
      onProgress?.(created.length, input.count);
      if (created.length > 0) {
        await queryClient.invalidateQueries({ queryKey: ['browsers'] });
        await fetchBrowsers(true);
      }
      return { created, failed: 0 };
    } catch {
      onProgress?.(0, input.count);
      return { created: [], failed: input.count };
    }
  }

  function updateCachedRecord(updated: BrowserProfileRecord) {
    queryClient.setQueryData<BrowserProfileRecord[]>(
      browsersQueryKey.value,
      (prev) => (prev ?? []).map((b) => (b.id === updated.id ? updated : b)),
    );
    if (detailTarget.value?.id === updated.id) {
      detailTarget.value = updated;
    }
  }

  const createMutation = useMutation(
    {
      mutationFn: (input: CreateBrowserInput) =>
        api.create({
          ...input,
          workspaceId: input.workspaceId || activeWorkspaceId.value,
        }),
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: ['browsers'] });
        await fetchBrowsers(true);
      },
    },
    queryClient,
  );

  const patchMutation = useMutation(
    {
      mutationFn: ({ id, patch }: { id: string; patch: PatchBrowserPatch }) =>
        withRowMutation(id, () => api.patch(id, patch)),
      onSuccess: (updated) => {
        updateCachedRecord(updated);
      },
    },
    queryClient,
  );

  const removeMutation = useMutation(
    {
      mutationFn: ({
        force,
        id,
        permanent = false,
      }: {
        force: boolean;
        id: string;
        permanent?: boolean;
      }) => withRowMutation(id, () => api.remove(id, force, permanent)),
      onSuccess: (_res, { id }) => {
        queryClient.setQueryData<BrowserProfileRecord[]>(
          browsersQueryKey.value,
          (prev) => (prev ?? []).filter((b) => b.id !== id),
        );
        trashedItems.value = trashedItems.value.filter((b) => b.id !== id);
        if (detailTarget.value?.id === id) {
          detailTarget.value = null;
        }
      },
    },
    queryClient,
  );

  async function fetchPresets() {
    if (presets.value.length > 0) return presets.value;
    const list = await api.listPresets();
    presets.value = Array.isArray(list) ? list : [];
    return presets.value;
  }

  async function fetchTrash() {
    trashLoading.value = true;
    try {
      const list = await api.listTrash({
        scope: scopeMode.value,
        workspaceId:
          scopeMode.value === 'workspace' ? activeWorkspaceId.value : undefined,
      });
      trashedItems.value = Array.isArray(list) ? list : [];
      return trashedItems.value;
    } finally {
      trashLoading.value = false;
    }
  }

  async function restoreProfile(id: string) {
    return await withRowMutation(id, async () => {
      const restored = await api.restore(id);
      trashedItems.value = trashedItems.value.filter((b) => b.id !== id);
      await fetchBrowsers(true);
      return restored;
    });
  }

  async function exportCookies(
    id: string,
    format: 'json' | 'netscape' = 'json',
  ) {
    return await api.exportCookies(id, format);
  }

  async function importCookies(id: string, input: ImportCookiesInput) {
    return await withRowMutation(id, () => api.importCookies(id, input));
  }

  async function inspectStealth(
    id: string,
    target: 'browserscan' | 'iphey' | 'sannysoft' = 'iphey',
  ) {
    const res = await withRowMutation(id, () => api.inspectStealth(id, target));
    await fetchBrowsers(true);
    return res;
  }

  const unbindMutation = useMutation(
    {
      mutationFn: (id: string) => withRowMutation(id, () => api.unbind(id)),
      onSuccess: async () => {
        await fetchBrowsers(true);
      },
    },
    queryClient,
  );

  const launchMutation = useMutation(
    {
      mutationFn: ({ id, opts }: { id: string; opts: StartSessionInput }) =>
        withRowMutation(id, () =>
          api.startSession(id, {
            ...opts,
            workArea: opts.workArea ?? getBrowserWorkArea(),
          }),
        ),
      onSuccess: async () => {
        await fetchBrowsers(true);
      },
    },
    queryClient,
  );

  const stopMutation = useMutation(
    {
      mutationFn: ({ force, id }: { force: boolean; id: string }) =>
        withRowMutation(id, () => api.stopSession(id, force)),
      onSuccess: async () => {
        await fetchBrowsers(true);
      },
    },
    queryClient,
  );

  const defaultMutation = useMutation(
    {
      mutationFn: (id: string) => withRowMutation(id, () => api.setDefault(id)),
      onSuccess: async () => {
        await fetchBrowsers(true);
      },
    },
    queryClient,
  );

  const cloneMutation = useMutation(
    {
      mutationFn: ({ id, input }: { id: string; input: CloneBrowserInput }) =>
        withRowMutation(id, () => api.clone(id, input)),
      onSuccess: async () => {
        await fetchBrowsers(true);
      },
    },
    queryClient,
  );

  const moveMutation = useMutation(
    {
      mutationFn: ({
        id,
        targetWorkspaceId,
      }: {
        id: string;
        targetWorkspaceId: string;
      }) => withRowMutation(id, () => api.move(id, { targetWorkspaceId })),
      onSuccess: async (moved, { id, targetWorkspaceId }) => {
        await fetchBrowsers(true);
        if (detailTarget.value?.id === id) {
          detailTarget.value =
            scopeMode.value === 'workspace' &&
            targetWorkspaceId !== activeWorkspaceId.value
              ? null
              : moved;
        }
      },
    },
    queryClient,
  );

  const extensionsMutation = useMutation(
    {
      mutationFn: ({ extensions, id }: { extensions: string[]; id: string }) =>
        withRowMutation(id, () => api.updateExtensions(id, extensions)),
      onSuccess: (updated) => {
        updateCachedRecord(updated);
      },
    },
    queryClient,
  );

  const batchDeleteMutation = useMutation(
    {
      mutationFn: ({ force, ids }: { force: boolean; ids: string[] }) =>
        api.batchDelete({ force, ids }),
      onSuccess: async () => {
        await fetchBrowsers(true);
      },
    },
    queryClient,
  );

  const importCsvMutation = useMutation(
    {
      mutationFn: (csvString: string) =>
        api.importCsv({ csvString, workspaceId: activeWorkspaceId.value }),
      onSuccess: async (res) => {
        if (res.imported > 0) {
          await fetchBrowsers(true);
        }
      },
    },
    queryClient,
  );

  const autoDetectMutation = useMutation(
    {
      mutationFn: () =>
        api.autoDetect({ workspaceId: activeWorkspaceId.value }),
      onSuccess: async () => {
        await fetchBrowsers(true);
      },
    },
    queryClient,
  );

  function probeProxy(proxy: string): Promise<ProbeProxyResult> {
    return api.probeProxy({ proxy, timeoutSecs: 5 });
  }

  function getBrowserWorkArea() {
    if (typeof window === 'undefined' || !window.screen) return undefined;
    const scr = window.screen as Screen & {
      availLeft?: number;
      availTop?: number;
    };
    const width = Math.round(scr.availWidth || 0);
    const height = Math.round(scr.availHeight || 0);
    if (width < 320 || height < 240) return undefined;
    return {
      offsetX: Number.isFinite(scr.availLeft) ? Number(scr.availLeft) : 0,
      offsetY: Number.isFinite(scr.availTop) ? Number(scr.availTop) : 0,
      screenHeight: height,
      screenWidth: width,
    };
  }

  async function batchLaunchSelected(targets: BrowserProfileRecord[] = []) {
    const stopped = targets.filter((b) => !b.isRunning);
    if (stopped.length === 0) {
      return {
        errors: [],
        skipReasons: [],
        skippedCap: 0,
        started: 0,
        total: 0,
      };
    }

    let staggerMs = 500;
    if (stopped.length > 1) {
      try {
        const settings = await api.settings?.get?.();
        const configured = settings?.resources?.launchStaggerMs;
        if (typeof configured === 'number' && Number.isFinite(configured)) {
          staggerMs = Math.max(0, Math.min(10_000, configured));
        }
      } catch {
        // Fall back to default stagger interval when settings are temporarily unavailable.
      }
    }

    const workArea = getBrowserWorkArea();
    const batchIds = stopped.map((profile) => profile.id);
    for (const id of batchIds) {
      if (!queuedIds.value.includes(id)) {
        queuedIds.value = [...queuedIds.value, id];
      }
    }

    const errors: string[] = [];
    const skipReasons: string[] = [];
    let started = 0;
    let skippedCap = 0;

    try {
      for (let idx = 0; idx < stopped.length; idx += 1) {
        const profile = stopped[idx];
        if (!profile || !queuedIds.value.includes(profile.id)) continue;

        queuedIds.value = queuedIds.value.filter((id) => id !== profile.id);
        try {
          await withRowMutation(profile.id, () =>
            api.startSession(profile.id, { workArea }),
          );
          started += 1;
        } catch (error_) {
          const msg =
            error_ instanceof Error
              ? error_.message
              : String(error_ || 'Launch failed');
          errors.push(msg);
          const status = (error_ as { status?: number })?.status;
          if (status === 429) {
            skippedCap += 1;
            const cleanReason = msg.replace(/^HTTP\s*429\s*:\s*/i, '').trim();
            if (cleanReason && !skipReasons.includes(cleanReason)) {
              skipReasons.push(cleanReason);
            }
          }
        }

        const hasRemainingInQueue =
          idx < stopped.length - 1 &&
          stopped
            .slice(idx + 1)
            .some((next) => queuedIds.value.includes(next.id));
        if (hasRemainingInQueue && staggerMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, staggerMs));
        }
      }
    } finally {
      const batchSet = new Set(batchIds);
      queuedIds.value = queuedIds.value.filter((id) => !batchSet.has(id));
    }

    if (started > 0) {
      await fetchBrowsers(true);
    }
    return {
      errors,
      skipReasons,
      skippedCap,
      started,
      total: stopped.length,
    };
  }

  function tileRunningWindows() {
    return api.tileWindows({ workArea: getBrowserWorkArea() });
  }

  function getLaunchDriverProgress(profile: BrowserProfileRecord) {
    if (profile.isRunning || !isMutating(profile.id)) return null;
    const targetVer = driversStore.resolveTargetDownloadVersion(
      profile.runtimeVersion,
    );
    const direct = driversStore.driverProgress[targetVer];
    if (
      direct &&
      (direct.stage === 'downloading' || direct.stage === 'extracting')
    ) {
      return { ...direct, version: targetVer };
    }
    if (!profile.runtimeVersion) {
      const entry = Object.entries(driversStore.driverProgress).find(
        ([, s]) => s.stage === 'downloading' || s.stage === 'extracting',
      );
      if (entry) {
        return { ...entry[1], version: entry[0] };
      }
    }
    return null;
  }

  async function batchStopSelected(targets: BrowserProfileRecord[] = []) {
    const running = targets.filter((b) => b.isRunning);
    if (running.length === 0) return { stopped: 0, total: 0 };
    const outcomes = await Promise.allSettled(
      running.map((profile) =>
        withRowMutation(profile.id, () => api.stopSession(profile.id, false)),
      ),
    );
    const stopped = outcomes.filter(
      (outcome) => outcome.status === 'fulfilled',
    ).length;
    if (stopped > 0) {
      await fetchBrowsers(true);
    }
    return { stopped, total: running.length };
  }

  async function batchRemoveSelected(force = false, targetIds: string[] = []) {
    if (targetIds.length === 0) {
      return { deleted: [], errors: [], skipped: [] };
    }
    return await batchDeleteMutation.mutateAsync({
      force,
      ids: [...targetIds],
    });
  }

  function recordLiveEvent(entry: Omit<BrowserSseEvent, 'id' | 'timestamp'>) {
    const now = new Date().toISOString();
    sseSeq += 1;
    lastEventAt.value = now;
    liveEvents.value = [
      {
        ...entry,
        id: `sse-${sseSeq}`,
        timestamp: now,
      },
      ...liveEvents.value,
    ].slice(0, MAX_SSE_EVENTS);
  }

  function clearLiveEvents() {
    liveEvents.value = [];
  }

  function resolveProfileWorkspaceId(id?: string): string | undefined {
    if (!id) return undefined;
    return items.value.find((b) => b.id === id)?.workspaceId;
  }

  const scopedLiveEvents = computed<BrowserSseEvent[]>(() => {
    if (scopeMode.value === 'all') {
      return liveEvents.value;
    }
    return liveEvents.value.filter(
      (evt) =>
        evt.category === 'driver' ||
        evt.type === 'workspace_switched' ||
        !evt.workspaceId ||
        evt.workspaceId === activeWorkspaceId.value,
    );
  });

  function resolveProfileLabel(id?: string): string {
    if (!id) return 'daemon';
    return items.value.find((b) => b.id === id)?.name || id;
  }

  function patchRunningStateFromSse(data: Record<string, any>) {
    if (data.type === 'browser_stopped' && data.all) {
      queryClient.setQueryData<BrowserProfileRecord[]>(
        browsersQueryKey.value,
        (prev) =>
          (prev ?? []).map((b) => ({
            ...b,
            debuggingPort: null,
            isRunning: false,
            pid: null,
            wsUrl: null,
          })),
      );
      if (detailTarget.value) {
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
      (prev) =>
        (prev ?? []).map((b) => (b.id === targetId ? { ...b, ...patch } : b)),
    );
    if (detailTarget.value?.id === targetId) {
      detailTarget.value = { ...detailTarget.value, ...patch };
    }
  }

  async function killAllSessions() {
    cancelLaunchQueue();
    killingAll.value = true;
    try {
      const res = await api.killAllSessions();
      patchRunningStateFromSse({ all: true, type: 'browser_stopped' });
      recordLiveEvent({
        action: 'kill_all',
        category: 'session',
        message: res.message || 'Stopped all running browser sessions',
        severity: 'warning',
        type: 'browser_stopped',
      });
      await fetchBrowsers(true);
      return res;
    } finally {
      killingAll.value = false;
    }
  }

  function scheduleSilentRefresh() {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      void queryClient.invalidateQueries({ queryKey: ['browsers'] });
      void fetchBrowsers(true);
    }, 150);
  }

  function subscribeEvents() {
    if (unsubscribeSse) return;
    sseStatus.value = 'connecting';
    unsubscribeSse = subscribeDaemonEvents(kernel.api.daemonPort, {
      onError: (nextStatus) => {
        sseStatus.value = nextStatus;
      },
      onEvent: (event) => {
        const data = event as Record<string, any>;
        sseStatus.value = 'open';
        if (data?.type === 'driver_download_progress' && data?.version) {
          const version = String(data.version);
          const prevStage = driversStore.driverProgress[version]?.stage;
          driversStore.applyProgressEvent({ ...data, version });
          if (
            data.stage === 'ready' ||
            data.stage === 'error' ||
            prevStage !== data.stage
          ) {
            let severity: BrowserSseEvent['severity'] = 'info';
            if (data.stage === 'error') {
              severity = 'error';
            } else if (data.stage === 'ready') {
              severity = 'success';
            }
            recordLiveEvent({
              action: String(data.stage ?? 'downloading'),
              category: 'driver',
              message:
                data.stage === 'error'
                  ? $t('browsers.sse_driver_failed', {
                      error: data.error || 'error',
                      version: String(data.version ?? ''),
                    })
                  : $t('browsers.sse_driver_progress', {
                      percent: Number(data.percent ?? 0),
                      stage: String(data.stage ?? ''),
                      version: String(data.version ?? ''),
                    }),
              severity,
              targetId: String(data.version),
              type: 'driver_download_progress',
            });
          }
        } else if (data?.type === 'driver_changed') {
          recordLiveEvent({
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
          void driversStore.fetchDrivers().catch(() => {});
        } else if (data?.type === 'browser_running') {
          const targetWs =
            typeof data.workspaceId === 'string'
              ? data.workspaceId
              : resolveProfileWorkspaceId(data.id);
          patchRunningStateFromSse(data);
          const label = resolveProfileLabel(data.id);
          const portSuffix = data.debuggingPort
            ? ` · :${data.debuggingPort}`
            : '';
          recordLiveEvent({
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
        } else if (data?.type === 'browser_stopped') {
          const targetWs =
            typeof data.workspaceId === 'string'
              ? data.workspaceId
              : resolveProfileWorkspaceId(data.id);
          patchRunningStateFromSse(data);
          const label = data.all
            ? $t('browsers.sse_all_sessions')
            : resolveProfileLabel(data.id);
          recordLiveEvent({
            action: 'stopped',
            category: 'session',
            message: $t('browsers.sse_browser_stopped', { label }),
            severity: 'warning',
            targetId: data.id,
            type: 'browser_stopped',
            workspaceId: targetWs,
          });
          scheduleSilentRefresh();
        } else if (
          data?.type === 'browser_changed' ||
          data?.type === 'proxy_changed' ||
          data?.type === 'settings_updated' ||
          data?.type === 'workspace_switched'
        ) {
          let message = $t('browsers.sse_browser_changed', {
            action: String(data.action || 'updated'),
            label: resolveProfileLabel(data.id),
          });
          if (data.type === 'workspace_switched') {
            message = $t('browsers.sse_workspace_switched');
          } else if (data.type === 'settings_updated') {
            message = $t('browsers.sse_settings_updated');
          } else if (data.type === 'proxy_changed') {
            message = $t('browsers.sse_proxy_changed', {
              action: String(data.action || 'updated'),
            });
            void proxiesStore.fetchProxies().catch(() => {});
          }
          const targetWs =
            typeof data.workspaceId === 'string'
              ? data.workspaceId
              : resolveProfileWorkspaceId(data.id);
          recordLiveEvent({
            action: data.action ? String(data.action) : undefined,
            category: data.type === 'browser_changed' ? 'session' : 'system',
            message,
            severity: 'info',
            targetId: data.id,
            type: String(data.type),
            workspaceId: targetWs,
          });
          scheduleSilentRefresh();
          if (data.type === 'settings_updated') {
            void driversStore.fetchDrivers().catch(() => {});
          }
        }
      },
      onOpen: () => {
        sseStatus.value = 'open';
      },
    });
  }

  function unsubscribeEvents() {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    if (unsubscribeSse) {
      unsubscribeSse();
      unsubscribeSse = null;
    }
    sseStatus.value = 'connecting';
  }

  watch(activeWorkspaceId, () => {
    detailTarget.value = null;
    workspaceActivityLogs.value = [];
    if (scopeMode.value === 'workspace') {
      void fetchBrowsers();
    }
  });

  watch(scopeMode, () => {
    void fetchBrowsers();
  });

  return {
    activeWorkspaceId,
    activityLoading,
    activityLogs,
    autoDetect: () => autoDetectMutation.mutateAsync(),
    batchLaunchSelected,
    batchRemoveSelected,
    batchStopSelected,
    cancelLaunchQueue,
    clearBrowserActivity,
    clearLiveEvents,
    clearWorkspaceActivity,
    cloneProfile: (id: string, input: CloneBrowserInput = {}) =>
      cloneMutation.mutateAsync({ id, input }),
    createProfile: (input: CreateBrowserInput) =>
      createMutation.mutateAsync(input),
    createProfilesBatch,
    deleteActivityLogs,
    detailLoading,
    detailTarget,
    error,
    exportCookies,
    fetchBrowserActivity,
    fetchBrowsers,
    fetchPresets,
    fetchTrash,
    fetchWorkspaceActivity,
    getLaunchDriverProgress,
    importCookies,
    importCsv: (csvString: string) => importCsvMutation.mutateAsync(csvString),
    inspectBrowser,
    inspectStealth,
    isMutating,
    isQueued,
    items,
    killAllSessions,
    killingAll,
    lastEventAt,
    launchProfile: (id: string, opts: StartSessionInput = {}) =>
      launchMutation.mutateAsync({ id, opts }),
    liveEvents,
    loading,
    makeDefaultProfile: async (id: string) => {
      await defaultMutation.mutateAsync(id);
    },
    moveProfileToWorkspace: (id: string, targetWorkspaceId: string) =>
      moveMutation.mutateAsync({ id, targetWorkspaceId }),
    mutatingIds,
    patchRunningStateFromSse,
    patchProfile: (id: string, patch: PatchBrowserPatch) =>
      patchMutation.mutateAsync({ id, patch }),
    presets,
    probeProxy,
    queuedIds,
    removeProfile: (id: string, force = false, permanent = false) =>
      removeMutation.mutateAsync({ force, id, permanent }),
    restoreProfile,
    scopeMode,
    scopedLiveEvents,
    sseStatus,
    stats,
    stopProfile: (id: string, force = false) =>
      stopMutation.mutateAsync({ force, id }),
    subscribeEvents,
    tileRunningWindows,
    trashLoading,
    trashedItems,
    unbindProfile: (id: string) => unbindMutation.mutateAsync(id),
    unsubscribeEvents,
    updateExtensions: (id: string, extensions: string[]) =>
      extensionsMutation.mutateAsync({
        extensions,
        id,
      }),
    workspaceActivityLoading,
    workspaceActivityLogs,
  };
});

import type {
  BatchCreateBrowsersInput,
  BatchNavigateBrowsersRequest,
  BatchPatchBrowsersInput,
  BrowserPresetItem,
  BrowserProfileRecord,
  BrowserSyncStatus,
  BrowserTabActionRequest,
  ClearBrowserStorageRequest,
  CloneBrowserInput,
  CreateBrowserInput,
  ImportBundleInput,
  ImportCookiesInput,
  PatchBrowserPatch,
  ProbeProxyResult,
  StartBrowserSyncInput,
  StartSessionInput,
} from '../api/browsers';

import { computed, ref, watch } from 'vue';

import { createKernelDaemonClient, useKernel } from '@operon/kernel';

import { useMutation, useQuery } from '@tanstack/vue-query';
import { defineStore } from 'pinia';

import { isProfileProxied } from '../components/browsers/columns';
import { $t } from '../locales';
import { useBrowserDriversStore } from './browser-drivers';
import { useBrowserEventsStore } from './browser-events';
import { getBrowsersQueryClient } from './query-client';

export type ScopeMode = 'all' | 'workspace';

/**
 * Owns browser profile CRUD, presets, launch queues, and active session lifecycle.
 */
export const useBrowsersStore = defineStore('browsers:profiles', () => {
  const kernel = useKernel();
  const api = createKernelDaemonClient(kernel.api).browsers;
  const driversStore = useBrowserDriversStore();
  const eventsStore = useBrowserEventsStore();
  const queryClient = getBrowsersQueryClient();

  const detailTarget = ref<BrowserProfileRecord | null>(null);
  const detailLoading = ref(false);
  const hasAttemptedFetch = ref(false);
  const silentRefreshing = ref(false);
  const presets = ref<BrowserPresetItem[]>([]);

  const scopeMode = ref<ScopeMode>('workspace');
  const mutatingIds = ref<string[]>([]);
  const queuedIds = ref<string[]>([]);
  const killingAll = ref(false);
  const syncState = ref<BrowserSyncStatus>({
    active: false,
    masterId: null,
    multiTabWarning: null,
    options: {
      mirrorKeyboard: true,
      mirrorMouse: true,
      mirrorNavigation: false,
      mirrorScroll: true,
    },
    slaveIds: [],
    startedAt: null,
    tabMode: 'single_tab',
  });

  let refreshTimer: null | ReturnType<typeof setTimeout> = null;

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
      placeholderData: (previousData) => previousData,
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
      staleTime: 15_000,
    },
    queryClient,
  );

  const items = computed<BrowserProfileRecord[]>(
    () => browsersQuery.data.value ?? [],
  );
  const hasResolved = computed(
    () => hasAttemptedFetch.value || browsersQuery.data.value !== undefined,
  );
  const initialLoading = computed(() => !hasResolved.value);
  const loading = computed(
    () => !silentRefreshing.value && browsersQuery.isFetching.value,
  );
  const error = computed<null | string>(() => {
    const err = browsersQuery.error.value;
    return err
      ? (err as Error).message || 'Failed to load browser profiles'
      : null;
  });

  const mutatingSet = computed(() => new Set(mutatingIds.value));
  const queuedSet = computed(() => new Set(queuedIds.value));

  const stats = computed(() => {
    const list = items.value;
    let running = 0;
    let proxied = 0;
    for (const item of list) {
      if (item.isRunning) running += 1;
      if (isProfileProxied(item)) proxied += 1;
    }
    return {
      direct: list.length - proxied,
      proxied,
      running,
      total: list.length,
    };
  });

  function setMutating(id: string, active: boolean) {
    if (active) {
      if (!mutatingSet.value.has(id)) {
        mutatingIds.value = [...mutatingIds.value, id];
      }
    } else if (mutatingSet.value.has(id)) {
      mutatingIds.value = mutatingIds.value.filter((item) => item !== id);
    }
  }

  function isMutating(id: string): boolean {
    return mutatingSet.value.has(id);
  }

  function isQueued(id: string): boolean {
    return queuedSet.value.has(id);
  }

  function cancelLaunchQueue() {
    queuedIds.value = [];
  }

  function syncDetail(list: BrowserProfileRecord[]) {
    if (!detailTarget.value) return;
    const refreshed = list.find((b) => b.id === detailTarget.value?.id);
    if (refreshed) {
      detailTarget.value = { ...detailTarget.value, ...refreshed };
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
      hasAttemptedFetch.value = true;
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
   * Creates profiles in one daemon request and refreshes the profile table once.
   */
  async function createProfilesBatch(
    input: BatchCreateBrowsersInput,
    onProgress?: (done: number, total: number) => void,
  ): Promise<{
    created: BrowserProfileRecord[];
    error?: string;
    failed: number;
  }> {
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
    } catch (error_) {
      onProgress?.(0, input.count);
      return {
        created: [],
        error: error_ instanceof Error ? error_.message : String(error_),
        failed: input.count,
      };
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

  function updateCachedRecords(records: BrowserProfileRecord[]) {
    if (records.length === 0) return;
    const map = new Map(records.map((r) => [r.id, r]));
    queryClient.setQueryData<BrowserProfileRecord[]>(
      browsersQueryKey.value,
      (prev) => (prev ?? []).map((b) => map.get(b.id) ?? b),
    );
    if (detailTarget.value && map.has(detailTarget.value.id)) {
      detailTarget.value = map.get(detailTarget.value.id) ?? detailTarget.value;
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

  const batchPatchMutation = useMutation(
    {
      mutationFn: (input: BatchPatchBrowsersInput) => api.batchPatch(input),
      onSuccess: (res) => {
        updateCachedRecords(res.updated);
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

  function exportBundle(id: string, includeProxy = false) {
    return withRowMutation(id, () => api.exportBundle(id, includeProxy));
  }

  async function importBundle(input: ImportBundleInput) {
    const res = await api.importBundle({
      ...input,
      workspaceId: input.workspaceId ?? (activeWorkspaceId.value || undefined),
    });
    await fetchBrowsers(true);
    return res;
  }

  function exportCookies(id: string, format: 'json' | 'netscape' = 'json') {
    return api.exportCookies(id, format);
  }

  function importCookies(id: string, input: ImportCookiesInput) {
    return withRowMutation(id, () => api.importCookies(id, input));
  }

  async function inspectStealth(
    id: string,
    mode: 'offline_cdp' = 'offline_cdp',
  ) {
    const res = await withRowMutation(id, () => api.inspectStealth(id, mode));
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
        withRowMutation(id, () => api.startSession(id, opts)),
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
        // Fall back to default stagger interval when settings are unavailable.
      }
    }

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
            api.startSession(profile.id, {}),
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
          }
          const cleanReason = msg.replace(/^HTTP\s*\d+\s*:\s*/i, '').trim();
          if (cleanReason && !skipReasons.includes(cleanReason)) {
            skipReasons.push(cleanReason);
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

  function tileRunningWindows(
    overrides: Parameters<typeof api.tileWindows>[0] = {},
  ) {
    return api.tileWindows(overrides);
  }

  function focusProfile(id: string) {
    return api.focus(id);
  }

  function listProfileTabs(id: string) {
    return api.listTabs(id);
  }

  function operateProfileTab(id: string, body: BrowserTabActionRequest) {
    return api.operateTab(id, body);
  }

  function activateProfileTab(id: string, targetId: string) {
    return api.activateTab(id, targetId);
  }

  function closeProfileTab(id: string, targetId: string) {
    return api.closeTab(id, targetId);
  }

  function batchNavigateProfiles(body: BatchNavigateBrowsersRequest) {
    return api.batchNavigate(body);
  }

  function captureProfileScreenshot(
    id: string,
    query?: {
      format?: 'jpeg' | 'png';
      fullPage?: boolean;
      quality?: number;
      targetId?: string;
    },
  ) {
    return api.captureScreenshot(id, query);
  }

  function clearProfileStorage(
    id: string,
    body: ClearBrowserStorageRequest = {},
  ) {
    return api.clearStorage(id, body);
  }

  async function fetchSyncStatus() {
    const res = await api.getSyncStatus();
    syncState.value = res;
    return res;
  }

  async function startSync(body: StartBrowserSyncInput) {
    const res = await api.startSync(body);
    syncState.value = res;
    return res;
  }

  async function stopSync() {
    const res = await api.stopSync();
    syncState.value = res;
    return res;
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

  function resolveProfileWorkspaceId(id?: string): string | undefined {
    if (!id) return undefined;
    return items.value.find((b) => b.id === id)?.workspaceId;
  }

  function resolveProfileLabel(id?: string): string {
    if (!id) return 'daemon';
    return items.value.find((b) => b.id === id)?.name || id;
  }

  function patchRunningStateFromSse(data: Record<string, any>) {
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
          'debuggingPort' in patch
            ? patch.debuggingPort
            : existing.debuggingPort;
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

  async function killAllSessions() {
    cancelLaunchQueue();
    killingAll.value = true;
    try {
      const res = await api.killAllSessions();
      patchRunningStateFromSse({ all: true, type: 'browser_stopped' });
      eventsStore.recordLiveEvent({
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

  eventsStore.onDaemonEvent((data) => {
    if (data?.type === 'browser_running') {
      const targetWs =
        typeof data.workspaceId === 'string'
          ? data.workspaceId
          : resolveProfileWorkspaceId(data.id);
      patchRunningStateFromSse(data);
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
    } else if (data?.type === 'browser_stopped') {
      const targetWs =
        typeof data.workspaceId === 'string'
          ? data.workspaceId
          : resolveProfileWorkspaceId(data.id);
      patchRunningStateFromSse(data);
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
    } else if (
      data?.type === 'browser_changed' ||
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
    } else if (data?.type === 'proxy_changed') {
      scheduleSilentRefresh();
    } else if (data?.type === 'browser_sync_updated') {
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

  function clearPendingRefresh() {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  }

  watch(activeWorkspaceId, () => {
    detailTarget.value = null;
    if (scopeMode.value === 'workspace') {
      void fetchBrowsers();
    }
  });

  watch(scopeMode, () => {
    void fetchBrowsers();
  });

  return {
    activeWorkspaceId,
    activateProfileTab,
    autoDetect: () => autoDetectMutation.mutateAsync(),
    batchLaunchSelected,
    batchNavigateProfiles,
    batchPatchProfiles: (input: BatchPatchBrowsersInput) =>
      batchPatchMutation.mutateAsync(input),
    batchRemoveSelected,
    batchStopSelected,
    cancelLaunchQueue,
    captureProfileScreenshot,
    clearPendingRefresh,
    clearProfileStorage,
    cloneProfile: (id: string, input: CloneBrowserInput = {}) =>
      cloneMutation.mutateAsync({ id, input }),
    closeProfileTab,
    createProfile: (input: CreateBrowserInput) =>
      createMutation.mutateAsync(input),
    createProfilesBatch,
    detailLoading,
    detailTarget,
    error,
    exportBundle,
    exportCookies,
    fetchBrowsers,
    fetchPresets,
    fetchSyncStatus,
    focusProfile,
    getLaunchDriverProgress,
    hasResolved,
    importBundle,
    importCookies,
    importCsv: (csvString: string) => importCsvMutation.mutateAsync(csvString),
    initialLoading,
    inspectBrowser,
    inspectStealth,
    isMutating,
    isQueued,
    items,
    killAllSessions,
    killingAll,
    launchProfile: (id: string, opts: StartSessionInput = {}) =>
      launchMutation.mutateAsync({ id, opts }),
    listProfileTabs,
    loading,
    makeDefaultProfile: async (id: string) => {
      await defaultMutation.mutateAsync(id);
    },
    moveProfileToWorkspace: (id: string, targetWorkspaceId: string) =>
      moveMutation.mutateAsync({ id, targetWorkspaceId }),
    mutatingIds,
    operateProfileTab,
    patchProfile: (id: string, patch: PatchBrowserPatch) =>
      patchMutation.mutateAsync({ id, patch }),
    patchRunningStateFromSse,
    presets,
    probeProxy,
    queuedIds,
    removeProfile: (id: string, force = false, permanent = false) =>
      removeMutation.mutateAsync({ force, id, permanent }),
    scopeMode,
    startSync,
    stats,
    stopProfile: (id: string, force = false) =>
      stopMutation.mutateAsync({ force, id }),
    stopSync,
    syncState,
    tileRunningWindows,
    unbindProfile: (id: string) => unbindMutation.mutateAsync(id),
    updateExtensions: (id: string, extensions: string[]) =>
      extensionsMutation.mutateAsync({
        extensions,
        id,
      }),
  };
});

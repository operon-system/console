import type {
  BatchLiveCheckRequest,
  BrowserSessionCheckRecord,
  BrowserSessionRow,
  LiveCheckPreset,
  LiveCheckRequest,
  ProfileLiveCheckResult,
} from '../api/browsers';

import { computed, ref } from 'vue';

import { useKernel } from '@operon/kernel';

import { defineStore } from 'pinia';

import { useBrowserEventsStore } from './browser-events';
import { useBrowsersStore } from './browsers';

export const useBrowserSessionsStore = defineStore('browsers:sessions', () => {
  const kernel = useKernel();
  const browsersStore = useBrowsersStore();
  const eventsStore = useBrowserEventsStore();

  const rows = ref<BrowserSessionRow[]>([]);
  const presets = ref<LiveCheckPreset[]>([]);
  const loading = ref(false);
  const checking = ref(false);
  const hasResolved = ref(false);

  const activeWorkspaceId = computed(() => kernel.workspace.activeId || '');

  function mergeProfileChecks(
    browserId: string,
    checks: BrowserSessionCheckRecord[],
  ) {
    const target = browsersStore.items.find((b) => b.id === browserId);
    if (!target) return;
    const map = new Map<string, BrowserSessionCheckRecord>();
    for (const item of target.sessionChecks ?? []) {
      map.set(item.domain, item);
    }
    for (const next of checks) {
      map.set(next.domain, next);
    }
    target.sessionChecks = [...map.values()].toSorted((a, b) =>
      a.domain.localeCompare(b.domain),
    );
  }

  function upsertSessionRow(
    browserId: string,
    check: BrowserSessionCheckRecord,
  ) {
    const profile = browsersStore.items.find((b) => b.id === browserId);
    const idx = rows.value.findIndex(
      (r) => r.browserId === browserId && r.domain === check.domain,
    );
    const nextRow: BrowserSessionRow = {
      ...check,
      browserName:
        profile?.name ||
        (idx === -1 ? browserId : rows.value[idx]?.browserName) ||
        browserId,
      proxy:
        profile?.proxy ??
        (idx === -1 ? null : (rows.value[idx]?.proxy ?? null)),
      workspaceId:
        profile?.workspaceId ||
        (idx === -1 ? activeWorkspaceId.value : rows.value[idx]?.workspaceId) ||
        '',
    };
    if (idx === -1) {
      rows.value = [nextRow, ...rows.value];
    } else {
      const copy = [...rows.value];
      copy[idx] = nextRow;
      rows.value = copy;
    }
  }

  eventsStore.onGatewayEvent((data) => {
    if (data?.type !== 'browser_event') return;
    if (data.action !== 'browser_session_checked') return;
    const browserId = data.browserId || data.targetId;
    const check = data.check as BrowserSessionCheckRecord | undefined;
    if (!browserId || !check?.domain) return;
    mergeProfileChecks(browserId, [check]);
    upsertSessionRow(browserId, check);
  });

  async function fetchPresets() {
    if (presets.value.length > 0) return presets.value;
    try {
      const res = await kernel.api.localGatewayFetch<LiveCheckPreset[]>(
        '/api/v1/browsers/live-check/presets',
        { silent: true },
      );
      presets.value = Array.isArray(res) ? res : [];
    } catch {
      // Fallback handled cleanly in UI if gateway unreachable
    }
    return presets.value;
  }

  async function fetchSessions(params?: {
    domain?: string;
    platformCode?: string;
    search?: string;
    statusCode?: number;
  }) {
    loading.value = true;
    try {
      const searchParams = new URLSearchParams();
      if (activeWorkspaceId.value && browsersStore.scopeMode !== 'all') {
        searchParams.set('workspaceId', activeWorkspaceId.value);
      }
      if (params?.domain) searchParams.set('domain', params.domain);
      if (params?.statusCode) {
        searchParams.set('statusCode', String(params.statusCode));
      }
      if (params?.platformCode) {
        searchParams.set('platformCode', params.platformCode);
      }
      if (params?.search) searchParams.set('search', params.search);
      const qs = searchParams.toString();
      const res = await kernel.api.localGatewayFetch<BrowserSessionRow[]>(
        `/api/v1/browsers/sessions${qs ? `?${qs}` : ''}`,
        { silent: true },
      );
      rows.value = Array.isArray(res) ? res : [];
      hasResolved.value = true;
      return rows.value;
    } finally {
      loading.value = false;
    }
  }

  async function runLiveCheck(
    ids: string[],
    payload: LiveCheckRequest,
  ): Promise<ProfileLiveCheckResult[]> {
    if (ids.length === 0) return [];
    checking.value = true;
    try {
      let results: ProfileLiveCheckResult[];
      const [firstId] = ids;
      if (ids.length === 1 && firstId) {
        const single =
          await kernel.api.localGatewayFetch<ProfileLiveCheckResult>(
            `/api/v1/browsers/${encodeURIComponent(firstId)}/live-check`,
            {
              body: JSON.stringify(payload),
              headers: { 'Content-Type': 'application/json' },
              method: 'POST',
            },
          );
        results = [single];
      } else {
        const batchPayload: BatchLiveCheckRequest = {
          ...payload,
          concurrency: 2,
          ids,
        };
        results = await kernel.api.localGatewayFetch<ProfileLiveCheckResult[]>(
          '/api/v1/browsers/batch/live-check',
          {
            body: JSON.stringify(batchPayload),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          },
        );
      }
      for (const item of results) {
        mergeProfileChecks(item.browserId, item.checks);
        for (const check of item.checks) {
          upsertSessionRow(item.browserId, check);
        }
      }
      return results;
    } finally {
      checking.value = false;
    }
  }

  return {
    checking,
    fetchPresets,
    fetchSessions,
    hasResolved,
    loading,
    presets,
    rows,
    runLiveCheck,
  };
});

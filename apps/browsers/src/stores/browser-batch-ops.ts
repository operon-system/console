import type { QueryClient } from '@tanstack/vue-query';

import type { Ref } from 'vue';

import type { createKernelGatewayClient } from '@operon/kernel';

import type {
  BatchCreateBrowsersInput,
  BrowserProfileRecord,
} from '../api/browsers';

type BrowsersApi = ReturnType<typeof createKernelGatewayClient>['browsers'];

export async function runBatchCreateProfiles(options: {
  activeWorkspaceId: string;
  api: BrowsersApi;
  fetchBrowsers: (silent?: boolean) => Promise<BrowserProfileRecord[]>;
  input: BatchCreateBrowsersInput;
  onProgress?: (done: number, total: number) => void;
  queryClient: QueryClient;
}): Promise<{
  created: BrowserProfileRecord[];
  error?: string;
  failed: number;
}> {
  const {
    activeWorkspaceId,
    api,
    fetchBrowsers,
    input,
    onProgress,
    queryClient,
  } = options;
  try {
    const res = await api.batchCreate({
      ...input,
      workspaceId: input.workspaceId || activeWorkspaceId,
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

export async function runStaggeredBatchLaunch(options: {
  api: BrowsersApi;
  fetchBrowsers: (silent?: boolean) => Promise<BrowserProfileRecord[]>;
  queuedIds: Ref<string[]>;
  targets: BrowserProfileRecord[];
  withRowMutation: <T>(id: string, fn: () => Promise<T>) => Promise<T>;
}) {
  const { api, fetchBrowsers, queuedIds, targets, withRowMutation } = options;
  const stopped = targets.filter((b) => !b.isRunning);
  if (stopped.length === 0) {
    return {
      errors: [],
      firstFailure: null,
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
  let firstFailure: null | {
    profile: BrowserProfileRecord;
    rawError: string;
  } = null;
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
        if (!firstFailure) {
          firstFailure = { profile, rawError: msg };
        }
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
    firstFailure,
    skipReasons,
    skippedCap,
    started,
    total: stopped.length,
  };
}

export async function runBatchStopProfiles(options: {
  api: BrowsersApi;
  fetchBrowsers: (silent?: boolean) => Promise<BrowserProfileRecord[]>;
  targets: BrowserProfileRecord[];
  withRowMutation: <T>(id: string, fn: () => Promise<T>) => Promise<T>;
}) {
  const { api, fetchBrowsers, targets, withRowMutation } = options;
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

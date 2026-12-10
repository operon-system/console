import type { CsvColumn } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../api/browsers';

import { computed } from 'vue';

import { downloadCsv, useAsyncAction, useClipboard } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { $t } from '../locales';
import { useBrowsersStore } from '../stores/browsers';
import { useProxiesStore } from '../stores/proxies';
import {
  buildBrowserLaunchPreview,
  createDefaultCliCommandOptions,
} from '../utils/cli-command-builder';
import { pushBrowserNotification, runSettledBatch } from './batch-runner';

export interface DriverFailureBannerPayload {
  code: string;
  message: string;
  profile: BrowserProfileRecord;
}

export interface BulkEditOpenOptions {
  mode?: 'full' | 'language';
  presetValues?: Record<string, any>;
  visibleFields?: readonly string[];
}

export interface UseBrowserActionsHooks {
  onBulkEdit?: (
    targets: BrowserProfileRecord[],
    options?: BulkEditOpenOptions,
    clearSelection?: () => void,
  ) => void;
  onCliCommand?: (targets: BrowserProfileRecord[]) => void;
  onCookies?: (profile: BrowserProfileRecord) => void;
  onDelete?: (
    targets: BrowserProfileRecord[],
    clearSelection?: () => void,
  ) => void;
  onEdit?: (profile: BrowserProfileRecord) => void;
  onLaunchFailure?: (payload: DriverFailureBannerPayload | null) => void;
}

const BROWSER_CSV_COLUMNS: readonly CsvColumn<BrowserProfileRecord>[] = [
  { key: 'id' },
  { key: 'name' },
  { key: 'userAgent' },
  { key: 'timezone' },
  { key: 'proxy' },
  { header: 'group', key: 'groupName' },
  {
    format: (tags) => (Array.isArray(tags) ? tags.join('|') : ''),
    key: 'tags',
  },
  { key: 'workspaceId' },
];

export function parseDriverFailureMessage(raw: string): {
  code: string;
  message: string;
} {
  if (raw.includes('DRIVER_DISK_FULL')) {
    return {
      code: 'DRIVER_DISK_FULL',
      message: $t('browsers.driver_err_disk'),
    };
  }
  if (raw.includes('DRIVER_CHECKSUM_MISMATCH')) {
    return {
      code: 'DRIVER_CHECKSUM_MISMATCH',
      message: $t('browsers.driver_err_checksum'),
    };
  }
  if (raw.includes('DRIVER_TIMEOUT')) {
    return {
      code: 'DRIVER_TIMEOUT',
      message: $t('browsers.driver_err_timeout'),
    };
  }
  if (raw.includes('DRIVER_DOWNLOAD_CANCELED')) {
    return {
      code: 'DRIVER_DOWNLOAD_CANCELED',
      message: $t('browsers.driver_canceled_msg'),
    };
  }
  if (
    raw.includes('DRIVER_NETWORK_ERROR') ||
    raw.includes('DRIVER_VERSION_NOT_FOUND')
  ) {
    return {
      code: 'DRIVER_NETWORK_ERROR',
      message: $t('browsers.driver_err_network'),
    };
  }
  if (raw.includes('PROXY_FAIL_CLOSED')) {
    return {
      code: 'PROXY_FAIL_CLOSED',
      message: $t('browsers.proxy_fail_closed_msg'),
    };
  }
  return { code: '', message: raw };
}

/**
 * Single source of truth for browser profile single and batch mutations,
 * proxy resolution, workspace moves, CSV export, and user notifications.
 */
export function useBrowserActions(hooks: UseBrowserActionsHooks = {}) {
  const kernel = useKernel();
  const store = useBrowsersStore();
  const proxiesStore = useProxiesStore();
  const { copyToClipboard } = useClipboard();
  const { executeAction } = useAsyncAction();
  const { execute: executeMove, isLoading: moving } = useAsyncAction();

  const workspaceItems = computed(() => kernel.workspace.items ?? []);

  function pushBellNotification(
    severity: 'error' | 'info' | 'success' | 'warning',
    title: string,
  ) {
    pushBrowserNotification(kernel, severity, title);
  }

  async function runWithToast(
    action: () => Promise<unknown>,
    fallbackError = $t('browsers.browser_action_failed'),
  ) {
    await executeAction(action, {
      errorFallback: fallbackError,
      notifyLink: '/browsers',
      success: (res) => (typeof res === 'string' && res ? res : ''),
      tracking: { action: 'browserAction', view: 'BrowsersActions' },
    });
  }

  function resolveProxyTargetUri(profile: BrowserProfileRecord): string {
    if (profile.proxyId) {
      const pooled = proxiesStore.items.find((p) => p.id === profile.proxyId);
      if (pooled?.displayUri?.trim()) return pooled.displayUri.trim();
    }
    return profile.proxy?.trim() || '';
  }

  function targetWorkspacesFor(profile: BrowserProfileRecord) {
    return workspaceItems.value.filter((ws) => ws.id !== profile.workspaceId);
  }

  async function toggleRun(profile: BrowserProfileRecord) {
    hooks.onLaunchFailure?.(null);
    if (profile.isRunning) {
      await runWithToast(async () => {
        await store.stopProfile(profile.id);
        return $t('browsers.browser_stopped_profile', { name: profile.name });
      });
      return;
    }

    try {
      await store.launchProfile(profile.id);
      pushBellNotification(
        'success',
        $t('browsers.browser_started_profile', { name: profile.name }),
      );
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      const parsed = parseDriverFailureMessage(raw);
      if (parsed.code) {
        if (parsed.code !== 'DRIVER_DOWNLOAD_CANCELED') {
          hooks.onLaunchFailure?.({
            code: parsed.code,
            message: parsed.message,
            profile,
          });
        }
        pushBellNotification('error', `${parsed.message} · ${profile.name}`);
      } else {
        pushBellNotification(
          'error',
          `${raw || $t('browsers.browser_action_failed')} · ${profile.name}`,
        );
      }
    }
  }

  async function setDefault(profile: BrowserProfileRecord) {
    if (profile.isDefault) return;
    await runWithToast(async () => {
      await store.makeDefaultProfile(profile.id);
      return $t('browsers.default_set_success', { name: profile.name });
    });
  }

  async function duplicate(profile: BrowserProfileRecord) {
    await runWithToast(async () => {
      const cloned = await store.cloneProfile(profile.id);
      return $t('browsers.cloned_success', { name: cloned.name });
    });
  }

  async function unbind(profile: BrowserProfileRecord) {
    await runWithToast(async () => {
      await store.unbindProfile(profile.id);
      return $t('browsers.browser_unbind_success', { name: profile.name });
    });
  }

  async function probeProxy(profile: BrowserProfileRecord) {
    const proxyUri = resolveProxyTargetUri(profile);
    if (!proxyUri) return;
    await executeAction(
      async () => {
        const res = await store.probeProxy(proxyUri);
        if (!res.alive) {
          throw new Error(
            $t('browsers.proxy_dead_msg', { error: res.error || 'timeout' }),
          );
        }
        return res;
      },
      {
        errorFallback: $t('browsers.browser_action_failed'),
        success: (res) =>
          $t('browsers.proxy_alive_msg', {
            ip: res.egressIp || 'unknown',
            rtt: res.rttMs,
          }),
        tracking: { action: 'probeProxy', view: 'BrowsersActions' },
      },
    );
  }

  async function inspectStealth(profile: BrowserProfileRecord) {
    await runWithToast(async () => {
      await store.inspectStealth(profile.id, 'iphey');
      return $t('browsers.stealth_inspect_started', { name: profile.name });
    });
  }

  async function moveToWorkspace(
    profile: BrowserProfileRecord,
    targetWorkspaceId: string,
  ) {
    if (!targetWorkspaceId || targetWorkspaceId === profile.workspaceId) return;
    await executeMove(
      () => store.moveProfileToWorkspace(profile.id, targetWorkspaceId),
      {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.moved_success'),
        tracking: { action: 'moveWorkspace', view: 'BrowsersActions' },
      },
    );
  }

  async function batchLaunch(rows: BrowserProfileRecord[]) {
    if (rows.length === 0) return;
    const { errors, skipReasons, started, total } =
      await store.batchLaunchSelected(rows);
    if (total === 0) {
      pushBellNotification('warning', $t('browsers.browser_batch_all_running'));
      return;
    }
    const failed = Math.max(0, total - started);
    const firstRawReason = skipReasons[0] || errors[0] || '';
    const parsedReason = firstRawReason
      ? parseDriverFailureMessage(firstRawReason)
      : { code: '', message: '' };
    const reasonText =
      parsedReason.message ||
      firstRawReason ||
      $t('browsers.host_limit_reached');
    const msg =
      failed > 0
        ? $t('browsers.batch_launch_partial', {
            reason: reasonText,
            skipped: failed,
            started,
            total,
          })
        : $t('browsers.browser_batch_started', {
            count: started,
            total,
          });
    if (started > 0 && failed === 0) {
      pushBellNotification('success', msg);
    } else if (started > 0) {
      pushBellNotification('warning', msg);
    } else {
      pushBellNotification('error', msg);
    }
  }

  async function batchStop(rows: BrowserProfileRecord[]) {
    if (rows.length === 0) return;
    const { stopped, total } = await store.batchStopSelected(rows);
    if (total === 0) {
      pushBellNotification(
        'warning',
        $t('browsers.browser_batch_none_running'),
      );
      return;
    }
    const msg = $t('browsers.browser_batch_stopped', {
      count: stopped,
      total,
    });
    if (stopped > 0) {
      pushBellNotification('success', msg);
    } else {
      pushBellNotification('error', msg);
    }
  }

  function exportCsv(rows: BrowserProfileRecord[]) {
    if (rows.length === 0) return;
    downloadCsv({
      columns: BROWSER_CSV_COLUMNS,
      filename: 'operon-browsers.csv',
      rows,
    });
    pushBellNotification(
      'success',
      $t('browsers.toast_exported_csv', { count: rows.length }),
    );
  }

  function copyCliCommand(targets: BrowserProfileRecord[]) {
    if (targets.length === 0) return;
    const command = buildBrowserLaunchPreview(
      targets,
      createDefaultCliCommandOptions(),
      resolveProxyTargetUri,
    );
    void copyToClipboard(command, $t('browsers.cli_dialog_copy_label'));
  }

  function requestCliCommand(targets: BrowserProfileRecord[]) {
    if (targets.length === 0) return;
    hooks.onCliCommand?.(targets);
  }

  function requestCookies(profile: BrowserProfileRecord) {
    hooks.onCookies?.(profile);
  }

  function requestDelete(
    targets: BrowserProfileRecord[],
    clearSelection?: () => void,
  ) {
    hooks.onDelete?.(targets, clearSelection);
  }

  function requestBulkEdit(
    targets: BrowserProfileRecord[],
    options?: BulkEditOpenOptions,
    clearSelection?: () => void,
  ) {
    if (targets.length === 0) return;
    hooks.onBulkEdit?.(targets, options, clearSelection);
  }

  function requestEdit(profile: BrowserProfileRecord) {
    hooks.onEdit?.(profile);
  }

  function availableTargetWorkspaces(targets: BrowserProfileRecord[]) {
    if (targets.length === 0) return [];
    return workspaceItems.value.filter((ws) =>
      targets.some((profile) => profile.workspaceId !== ws.id),
    );
  }

  async function runBatchMutation<TResult>(options: {
    eligible: BrowserProfileRecord[];
    formatMessage: (succeeded: number, total: number) => string;
    isSuccess?: (value: TResult) => boolean;
    runMany: (item: BrowserProfileRecord) => Promise<TResult>;
    runSingle: (item: BrowserProfileRecord) => Promise<void>;
  }) {
    await runSettledBatch({
      ...options,
      notify: pushBellNotification,
    });
  }

  async function probeProxyBatch(rows: BrowserProfileRecord[]) {
    await runBatchMutation({
      eligible: rows.filter((r) => Boolean(resolveProxyTargetUri(r))),
      formatMessage: (alive, total) =>
        $t('browsers.batch_probe_done', {
          alive,
          dead: total - alive,
          total,
        }),
      isSuccess: (res: { alive: boolean }) => res.alive,
      runMany: (r) => store.probeProxy(resolveProxyTargetUri(r)),
      runSingle: probeProxy,
    });
  }

  async function duplicateBatch(rows: BrowserProfileRecord[]) {
    await runBatchMutation({
      eligible: rows,
      formatMessage: (count, total) =>
        $t('browsers.batch_duplicate_done', { count, total }),
      runMany: (r) => store.cloneProfile(r.id),
      runSingle: duplicate,
    });
  }

  async function unbindBatch(rows: BrowserProfileRecord[]) {
    await runBatchMutation({
      eligible: rows.filter((r) => !r.isRunning),
      formatMessage: (count, total) =>
        $t('browsers.batch_unbind_done', { count, total }),
      runMany: (r) => store.unbindProfile(r.id),
      runSingle: unbind,
    });
  }

  async function inspectStealthBatch(rows: BrowserProfileRecord[]) {
    await runBatchMutation({
      eligible: rows,
      formatMessage: (count, total) =>
        $t('browsers.batch_stealth_done', { count, total }),
      runMany: (r) => store.inspectStealth(r.id, 'iphey'),
      runSingle: inspectStealth,
    });
  }

  async function moveToWorkspaceBatch(
    rows: BrowserProfileRecord[],
    targetWorkspaceId: string,
  ) {
    await runBatchMutation({
      eligible: rows.filter(
        (r) => !r.isRunning && r.workspaceId !== targetWorkspaceId,
      ),
      formatMessage: (count, total) =>
        $t('browsers.batch_move_done', { count, total }),
      runMany: (r) => store.moveProfileToWorkspace(r.id, targetWorkspaceId),
      runSingle: (r) => moveToWorkspace(r, targetWorkspaceId),
    });
  }

  return {
    availableTargetWorkspaces,
    batchLaunch,
    batchStop,
    copyCliCommand,
    duplicate,
    duplicateBatch,
    exportCsv,
    inspectStealth,
    inspectStealthBatch,
    moveToWorkspace,
    moveToWorkspaceBatch,
    moving,
    probeProxy,
    probeProxyBatch,
    pushBellNotification,
    requestBulkEdit,
    requestCliCommand,
    requestCookies,
    requestDelete,
    requestEdit,
    runWithToast,
    setDefault,
    targetWorkspacesFor,
    toggleRun,
    unbind,
    unbindBatch,
  };
}

export type BrowserActionsExecutor = ReturnType<typeof useBrowserActions>;

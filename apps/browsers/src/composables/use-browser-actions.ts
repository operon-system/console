import type { CsvColumn } from '@operon/common-ui';

import type {
  BrowserProfileRecord,
  StartSessionInput,
  StealthAuditResult,
} from '../api/browsers';

import { downloadCsv, useAsyncAction } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { downloadFileFromBlobPart } from '@operon-core/shared/utils';

import { $t } from '../locales';
import { useBrowsersStore } from '../stores/browsers';
import { useProxiesStore } from '../stores/proxies';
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
  onBatchNavigate?: (targets: BrowserProfileRecord[]) => void;
  onBulkEdit?: (
    targets: BrowserProfileRecord[],
    options?: BulkEditOpenOptions,
    clearSelection?: () => void,
  ) => void;
  onCliCommand?: (targets: BrowserProfileRecord[]) => void;
  onCookies?: (profile: BrowserProfileRecord) => void;
  onCopySpecs?: (targets: BrowserProfileRecord[]) => void;
  onDelete?: (
    targets: BrowserProfileRecord[],
    clearSelection?: () => void,
  ) => void;
  onEdit?: (profile: BrowserProfileRecord) => void;
  onLaunchFailure?: (payload: DriverFailureBannerPayload | null) => void;
  onLaunchWithUrl?: (profile: BrowserProfileRecord) => void;
  onSnapshot?: (targets: BrowserProfileRecord[]) => void;
  onStealthAudit?: (report: StealthAuditResult) => void;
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
  const { executeAction } = useAsyncAction();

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

  async function toggleRun(
    profile: BrowserProfileRecord,
    launchOpts: StartSessionInput = {},
  ) {
    hooks.onLaunchFailure?.(null);
    if (profile.isRunning) {
      await runWithToast(async () => {
        await store.stopProfile(profile.id);
        return $t('browsers.browser_stopped_profile', { name: profile.name });
      });
      return;
    }

    try {
      await store.launchProfile(profile.id, launchOpts);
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

  async function focusProfile(profile: BrowserProfileRecord) {
    if (!profile.isRunning) return;
    await runWithToast(async () => {
      await store.focusProfile(profile.id);
      return $t('browsers.focus_window_done', { name: profile.name });
    });
  }

  async function runWindowArrangement(
    rows: BrowserProfileRecord[],
    windowState: 'minimized' | 'normal',
  ) {
    const runningIds = rows.filter((r) => r.isRunning).map((r) => r.id);
    if (runningIds.length === 0) {
      pushBellNotification(
        'warning',
        $t('browsers.browser_batch_none_running'),
      );
      return;
    }
    const workArea =
      typeof window === 'undefined'
        ? undefined
        : {
            offsetX: Math.round(
              (window.screen as Screen & { availLeft?: number }).availLeft ?? 0,
            ),
            offsetY: Math.round(
              (window.screen as Screen & { availTop?: number }).availTop ?? 0,
            ),
            screenHeight: Math.round(
              window.screen.availHeight || window.innerHeight || 1080,
            ),
            screenWidth: Math.round(
              window.screen.availWidth || window.innerWidth || 1920,
            ),
          };
    await runWithToast(async () => {
      const res = await store.tileRunningWindows({
        browserIds: runningIds,
        windowState,
        ...(windowState === 'normal' && workArea ? { workArea } : {}),
      });
      if (windowState === 'minimized') {
        return $t('browsers.minimize_windows_done', { count: res.tiled });
      }
      return $t('browsers.tile_windows_done', {
        cols: res.columns,
        rows: res.rows,
        tiled: res.tiled,
      });
    });
  }

  async function tileSelected(rows: BrowserProfileRecord[]) {
    await runWindowArrangement(rows, 'normal');
  }

  async function minimizeWindows(rows: BrowserProfileRecord[]) {
    await runWindowArrangement(rows, 'minimized');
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

  function assertValidStealthReport(report: StealthAuditResult): void {
    if (typeof report?.score !== 'number' || !Array.isArray(report?.checks)) {
      throw new TypeError($t('browsers.stealth_audit_stale_daemon'));
    }
  }

  async function inspectStealth(profile: BrowserProfileRecord) {
    await runWithToast(async () => {
      const report = await store.inspectStealth(profile.id, 'offline_cdp');
      assertValidStealthReport(report);
      hooks.onStealthAudit?.(report);
      return $t('browsers.stealth_audit_done_summary', {
        failed: report.failed,
        name: profile.name,
        passed: report.passed,
        score: report.score,
      });
    });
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

  async function exportBundle(
    profile: BrowserProfileRecord,
    includeProxy = false,
  ) {
    await runWithToast(async () => {
      const res = await store.exportBundle(profile.id, includeProxy);
      const binary = atob(res.zipBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.codePointAt(i) ?? 0;
      }
      downloadFileFromBlobPart({
        fileName: res.filename,
        source: new Blob([bytes], { type: 'application/zip' }),
      });
      return $t('browsers.export_zip_done', {
        cookies: res.cookieCount,
        name: profile.name,
      });
    });
  }

  function requestBatchNavigate(targets: BrowserProfileRecord[]) {
    if (targets.length === 0) return;
    hooks.onBatchNavigate?.(targets);
  }

  function requestLaunchWithUrl(profile: BrowserProfileRecord) {
    hooks.onLaunchWithUrl?.(profile);
  }

  function requestSnapshot(targets: BrowserProfileRecord[]) {
    if (targets.length === 0) return;
    hooks.onSnapshot?.(targets);
  }

  async function clearStorage(profile: BrowserProfileRecord) {
    if (!profile.isRunning) return;
    await runWithToast(async () => {
      await store.clearProfileStorage(profile.id, { includeCookies: false });
      return $t('browsers.clear_storage_done', { name: profile.name });
    });
  }

  async function clearStorageBatch(rows: BrowserProfileRecord[]) {
    await runBatchMutation({
      eligible: rows.filter((r) => r.isRunning),
      formatMessage: (count, total) =>
        $t('browsers.batch_clear_storage_done', { count, total }),
      runMany: (r) =>
        store.clearProfileStorage(r.id, { includeCookies: false }),
      runSingle: clearStorage,
    });
  }

  async function batchNavigate(payload: {
    action: 'goto' | 'reload';
    newTab: boolean;
    targets: BrowserProfileRecord[];
    url?: string;
  }) {
    const runningIds = payload.targets
      .filter((t) => t.isRunning)
      .map((t) => t.id);
    if (runningIds.length === 0) {
      pushBellNotification(
        'warning',
        $t('browsers.browser_batch_none_running'),
      );
      return;
    }
    await runWithToast(async () => {
      const res = await store.batchNavigateProfiles({
        action: payload.action,
        browserIds: runningIds,
        newTab: payload.newTab,
        ...(payload.url ? { url: payload.url } : {}),
      });
      return $t('browsers.batch_nav_done', {
        succeeded: res.succeeded,
        total: res.succeeded + res.failed,
      });
    });
  }

  function requestCliCommand(targets: BrowserProfileRecord[]) {
    if (targets.length === 0) return;
    hooks.onCliCommand?.(targets);
  }

  function requestCopySpecs(targets: BrowserProfileRecord[]) {
    if (targets.length === 0) return;
    hooks.onCopySpecs?.(targets);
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
    let firstReport: null | StealthAuditResult = null;
    await runBatchMutation({
      eligible: rows,
      formatMessage: (count, total) =>
        $t('browsers.batch_stealth_done', { count, total }),
      runMany: async (r) => {
        const res = await store.inspectStealth(r.id, 'offline_cdp');
        assertValidStealthReport(res);
        if (!firstReport) {
          firstReport = res;
        }
      },
      runSingle: inspectStealth,
    });
    if (firstReport) {
      hooks.onStealthAudit?.(firstReport);
    }
  }

  return {
    batchLaunch,
    batchNavigate,
    batchStop,
    clearStorage,
    clearStorageBatch,
    duplicate,
    duplicateBatch,
    exportBundle,
    exportCsv,
    focusProfile,
    inspectStealth,
    inspectStealthBatch,
    minimizeWindows,
    probeProxy,
    probeProxyBatch,
    pushBellNotification,
    requestBatchNavigate,
    requestBulkEdit,
    requestCliCommand,
    requestCookies,
    requestCopySpecs,
    requestDelete,
    requestEdit,
    requestLaunchWithUrl,
    requestSnapshot,
    runWithToast,
    tileSelected,
    toggleRun,
    unbind,
    unbindBatch,
  };
}

export type BrowserActionsExecutor = ReturnType<typeof useBrowserActions>;

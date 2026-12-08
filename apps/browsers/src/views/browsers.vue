<script lang="ts" setup>
import type {
  CsvColumn,
  OperonVxeGridExpose,
  VxeTableDefines,
} from '@operon/common-ui';

import type {
  BatchCreateBrowsersInput,
  BrowserProfileRecord,
} from '../api/browsers';

import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { routeLocationKey } from 'vue-router';

import {
  createClientVxeFetcher,
  downloadCsv,
  EmptyState,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
  SecondarySidebarPortal,
  useAsyncAction,
  useOperonVxeTable,
} from '@operon/common-ui';
import {
  useDaemonHeartbeat,
  useKernel,
  useSecondarySidebar,
} from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Globe,
  History,
  Laptop,
  LayoutGrid,
  RotateCcw,
  Server,
  Trash2,
  Upload,
  X,
} from '@lucide/vue';

import ActivityPanel from '../components/browsers/activity-panel.vue';
import BatchCreateDialog from '../components/browsers/batch-create-dialog.vue';
import BrowserDeleteDialog from '../components/browsers/browser-delete-dialog.vue';
import BrowserDetailSheet from '../components/browsers/browser-detail-sheet.vue';
import BrowserFormSheet from '../components/browsers/browser-form-sheet.vue';
import BrowserImportCsvDialog from '../components/browsers/browser-import-csv-dialog.vue';
import BrowserSettingsSheet from '../components/browsers/browser-settings-sheet.vue';
import BrowsersTableBulkBar from '../components/browsers/browsers-table-bulk-bar.vue';
import BrowsersTableMetrics from '../components/browsers/browsers-table-metrics.vue';
import BrowsersTableRowActions from '../components/browsers/browsers-table-row-actions.vue';
import {
  createBrowserFacetExtractors,
  createBrowserFilterFields,
  createBrowserRowActionGroups,
  createBrowsersGridOptions,
  createBrowserToggleColumns,
  DEFAULT_BROWSER_COLUMN_VISIBILITY,
  formatActivityDisplay,
  formatBrowserTimestamp,
  formatProxyDisplay,
} from '../components/browsers/columns';
import CommandCenterHud from '../components/browsers/command-center-hud.vue';
import CookiesDialog from '../components/browsers/cookies-dialog.vue';
import SseMissionPanel from '../components/browsers/sse-mission-panel.vue';
import TrashPanel from '../components/browsers/trash-panel.vue';
import DriversPanel from '../components/drivers/drivers-panel.vue';
import ProxiesPanel from '../components/proxies/proxies-panel.vue';
import { $t } from '../locales';
import { useBrowserDriversStore } from '../stores/browser-drivers';
import { useBrowsersStore } from '../stores/browsers';
import { useProxiesStore } from '../stores/proxies';

defineOptions({ name: 'BrowsersView' });

type CenterPanel = 'activity' | 'drivers' | 'profiles' | 'proxies' | 'trash';

const store = useBrowsersStore();
const driversStore = useBrowserDriversStore();
const proxiesStore = useProxiesStore();
const kernel = useKernel();
const daemon = useDaemonHeartbeat({ intervalMs: 5000 });
const { execute: executeAction } = useAsyncAction();
const { execute: executeDelete, isLoading: deleteLoading } = useAsyncAction();
const maybeRoute = inject(routeLocationKey, null);

function pushBellNotification(
  severity: 'error' | 'info' | 'success' | 'warning',
  title: string,
) {
  const channels: ('in-app' | 'toast')[] =
    severity === 'error' ? ['in-app', 'toast'] : ['in-app'];
  if (kernel.notifications?.push) {
    void kernel.notifications.push({
      channels,
      link: '/browsers',
      severity,
      title,
    });
    return;
  }
  kernel.events?.notify(severity, title);
}

function getQueryPanel(): string {
  return (
    (typeof maybeRoute?.query?.panel === 'string'
      ? maybeRoute.query.panel
      : new URLSearchParams(window.location.search).get('panel')) || ''
  );
}

function resolveInitialPanel(): CenterPanel {
  const queryPanel = getQueryPanel();
  if (
    queryPanel === 'activity' ||
    queryPanel === 'drivers' ||
    queryPanel === 'proxies' ||
    queryPanel === 'trash'
  ) {
    return queryPanel;
  }
  return 'profiles';
}

const activePanel = ref<CenterPanel>(resolveInitialPanel());
const secondarySidebar = useSecondarySidebar();

const formOpen = ref(false);
const formTarget = ref<BrowserProfileRecord | null>(null);
const detailOpen = ref(false);
const cookiesOpen = ref(false);
const cookiesTarget = ref<BrowserProfileRecord | null>(null);
const importOpen = ref(false);
const settingsOpen = ref(false);
const deleteOpen = ref(false);
const deleteTargets = ref<BrowserProfileRecord[]>([]);
let clearSelectionFn: (() => void) | null = null;

/** Batch-create progress, surfaced on the New Profile button while running. */
const batchProgress = ref(0);
const batchTotal = ref(0);
const batchOpen = ref(false);

const runningProfiles = computed(() =>
  store.items.filter((item) => item.isRunning),
);

const installedDriverCount = computed(
  () => driversStore.drivers.filter((d) => d.installed).length,
);

let activityPollTimer: null | ReturnType<typeof setInterval> = null;

function syncActivityPolling() {
  if (activityPollTimer) {
    clearInterval(activityPollTimer);
    activityPollTimer = null;
  }
  if (
    activePanel.value === 'profiles' &&
    daemon.isHealthy.value &&
    runningProfiles.value.length > 0
  ) {
    activityPollTimer = setInterval(() => {
      void store.fetchBrowsers(true).catch(() => {});
    }, 4000);
  }
}

watch(
  [
    activePanel,
    () => daemon.isHealthy.value,
    () => runningProfiles.value.length,
  ],
  syncActivityPolling,
  { immediate: true },
);

onMounted(() => {
  if (getQueryPanel() === 'live') {
    secondarySidebar.open();
  }
  store.subscribeEvents();
  if (daemon.isHealthy.value) {
    void store.fetchBrowsers();
    void driversStore.fetchDrivers().catch(() => {});
  }
});

onBeforeUnmount(() => {
  if (activityPollTimer) {
    clearInterval(activityPollTimer);
    activityPollTimer = null;
  }
  store.unsubscribeEvents();
});

watch(
  () => daemon.isHealthy.value,
  (healthy) => {
    if (healthy) {
      store.subscribeEvents();
      void store.fetchBrowsers();
      void driversStore.fetchDrivers().catch(() => {});
    }
  },
);

watch(
  () => maybeRoute?.query?.panel,
  (panel) => {
    if (panel === 'live') {
      secondarySidebar.open();
      return;
    }
    if (
      panel === 'activity' ||
      panel === 'drivers' ||
      panel === 'profiles' ||
      panel === 'proxies' ||
      panel === 'trash'
    ) {
      activePanel.value = panel;
    }
  },
);

watch(activePanel, (panel) => {
  if (!daemon.isHealthy.value) return;
  if (panel === 'proxies') {
    void proxiesStore.fetchProxies().catch(() => {});
  } else if (panel === 'trash') {
    void store.fetchTrash().catch(() => {});
  } else if (panel === 'activity') {
    void store.fetchWorkspaceActivity().catch(() => {});
  }
});

watch(
  () => store.activeWorkspaceId,
  () => {
    detailOpen.value = false;
    formOpen.value = false;
    formTarget.value = null;
    cookiesOpen.value = false;
    cookiesTarget.value = null;
    deleteOpen.value = false;
    deleteTargets.value = [];
    clearSelectionFn?.();
    if (daemon.isHealthy.value && activePanel.value === 'trash') {
      void store.fetchTrash().catch(() => {});
    }
  },
);

function openCreateModal() {
  formTarget.value = null;
  formOpen.value = true;
}

async function handleCreateBatch(
  payload: Omit<BatchCreateBrowsersInput, 'workspaceId'>,
) {
  if (batchTotal.value > 0) return;

  batchProgress.value = 0;
  batchTotal.value = payload.count;
  batchOpen.value = false;

  const { created, failed } = await store.createProfilesBatch(
    {
      ...payload,
      namePrefix: payload.namePrefix || $t('browsers.batch_name_prefix'),
    },
    (done, total) => {
      batchProgress.value = done;
      batchTotal.value = total;
    },
  );

  batchTotal.value = 0;
  batchProgress.value = 0;

  if (created.length > 0) {
    pushBellNotification(
      failed > 0 ? 'warning' : 'success',
      $t('browsers.batch_created', { count: created.length }),
    );
  }
  if (failed > 0 && created.length === 0) {
    pushBellNotification('error', $t('browsers.batch_failed'));
  }
}

function openEditModal(profile: BrowserProfileRecord) {
  formTarget.value = profile;
  formOpen.value = true;
}

async function openInspectSheet(profile: BrowserProfileRecord) {
  store.detailTarget = profile;
  detailOpen.value = true;
  try {
    await store.inspectBrowser(profile.id);
  } catch {
    // retain table snapshot on detail fetch error
  }
}

async function openInspectById(id: string) {
  const existing = store.items.find((b) => b.id === id);
  if (existing) {
    await openInspectSheet(existing);
  }
}

function openSingleDelete(profile: BrowserProfileRecord) {
  clearSelectionFn = null;
  deleteTargets.value = [profile];
  deleteOpen.value = true;
}

function openBatchDelete(
  rows: BrowserProfileRecord[],
  clearSelection: () => void,
) {
  if (rows.length === 0) return;
  clearSelectionFn = clearSelection;
  deleteTargets.value = [...rows];
  deleteOpen.value = true;
}

async function handleConfirmDelete(force: boolean) {
  if (deleteTargets.value.length === 0) return;
  const targets = deleteTargets.value;
  const result = await executeDelete(
    async () => {
      if (targets.length === 1 && targets[0]) {
        await store.removeProfile(targets[0].id, force);
        pushBellNotification(
          'success',
          $t('browsers.deleted_success', { name: targets[0].name }),
        );
        return;
      }
      const res = await store.batchRemoveSelected(
        force,
        targets.map((p) => p.id),
      );
      clearSelectionFn?.();
      clearSelectionFn = null;
      const msg = `${res.deleted.length} deleted, ${res.skipped.length} skipped`;
      if (res.deleted.length > 0) {
        pushBellNotification('success', msg);
      } else {
        pushBellNotification('warning', msg);
      }
    },
    {
      errorFallback: $t('browsers.browser_action_failed'),
      tracking: { action: 'deleteProfiles', view: 'BrowsersView' },
    },
  );
  if (result.ok) {
    deleteOpen.value = false;
  }
}

function handleFormSaved(mode: 'create' | 'restart' | 'update', name: string) {
  const key =
    mode === 'create' ? 'browsers.created_success' : 'browsers.updated_success';
  pushBellNotification('success', $t(key, { name }));
}

async function runWithToast(
  action: () => Promise<unknown>,
  fallbackError = $t('browsers.browser_action_failed'),
) {
  await executeAction(action, {
    errorFallback: fallbackError,
    notifyLink: '/browsers',
    success: (res) => (typeof res === 'string' && res ? res : ''),
    tracking: { action: 'browserAction', view: 'BrowsersView' },
  });
}

const launchFailureBanner = ref<null | {
  code: string;
  message: string;
  profile: BrowserProfileRecord;
}>(null);

function parseDriverFailureMessage(raw: string): {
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
  return { code: '', message: raw };
}

async function handleToggleRun(profile: BrowserProfileRecord) {
  launchFailureBanner.value = null;
  if (profile.isRunning) {
    await runWithToast(async () => {
      await store.stopProfile(profile.id);
      return $t('browsers.browser_stopped_profile', {
        name: profile.name,
      });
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
        launchFailureBanner.value = {
          code: parsed.code,
          message: parsed.message,
          profile,
        };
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

async function handleCancelDriverLaunch(version: string) {
  await driversStore.cancelDownload(version);
}

async function handleTileWindows() {
  if (store.stats.running === 0) {
    pushBellNotification('warning', $t('browsers.tile_windows_empty'));
    return;
  }
  await runWithToast(async () => {
    const res = await store.tileRunningWindows();
    if (res.tiled === 0) {
      return $t('browsers.tile_windows_empty');
    }
    return $t('browsers.tile_windows_done', {
      cols: res.columns,
      rows: res.rows,
      tiled: res.tiled,
    });
  });
}

async function handleKillAll() {
  await runWithToast(async () => {
    const res = await store.killAllSessions();
    return res.message || $t('browsers.cmd_stop_all_done');
  });
}

async function handleDuplicate(profile: BrowserProfileRecord) {
  await runWithToast(async () => {
    const cloned = await store.cloneProfile(profile.id);
    return $t('browsers.cloned_success', { name: cloned.name });
  });
}

async function handleSetDefault(profile: BrowserProfileRecord) {
  await runWithToast(async () => {
    await store.makeDefaultProfile(profile.id);
    return $t('browsers.default_set_success', {
      name: profile.name,
    });
  });
}

async function handleUnbind(profile: BrowserProfileRecord) {
  await runWithToast(async () => {
    await store.unbindProfile(profile.id);
    return $t('browsers.browser_unbind_success', {
      name: profile.name,
    });
  });
}

async function handleProbeRow(profile: BrowserProfileRecord) {
  const proxyUri = profile.proxy;
  if (!proxyUri) return;
  await executeAction(
    async () => {
      const res = await store.probeProxy(proxyUri);
      if (!res.alive) {
        throw new Error(
          $t('browsers.proxy_dead_msg', {
            error: res.error || 'timeout',
          }),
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
      tracking: { action: 'probeProxy', view: 'BrowsersView' },
    },
  );
}

async function handleBatchLaunch(rows: BrowserProfileRecord[]) {
  if (rows.length === 0) return;
  const { skipReasons, skippedCap, started, total } =
    await store.batchLaunchSelected(rows);
  if (total === 0) {
    pushBellNotification('warning', $t('browsers.browser_batch_all_running'));
    return;
  }
  const msg =
    skippedCap > 0
      ? $t('browsers.batch_launch_partial', {
          reason: skipReasons[0] || $t('browsers.host_limit_reached'),
          skipped: skippedCap,
          started,
          total,
        })
      : $t('browsers.browser_batch_started', {
          count: started,
          total,
        });
  if (started > 0 && skippedCap === 0) {
    pushBellNotification('success', msg);
  } else if (started > 0) {
    pushBellNotification('warning', msg);
  } else {
    pushBellNotification('error', msg);
  }
}

async function handleBatchStop(rows: BrowserProfileRecord[]) {
  if (rows.length === 0) return;
  const { stopped, total } = await store.batchStopSelected(rows);
  if (total === 0) {
    pushBellNotification('warning', $t('browsers.browser_batch_none_running'));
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

function handleExportCsv(rows: BrowserProfileRecord[]) {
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

async function handleRefreshActive() {
  await runWithToast(async () => {
    if (activePanel.value === 'drivers') {
      await driversStore.fetchDrivers();
      return;
    }
    if (activePanel.value === 'proxies') {
      await proxiesStore.fetchProxies();
      return;
    }
    if (activePanel.value === 'trash') {
      await store.fetchTrash();
      return;
    }
    await store.fetchBrowsers();
  });
}

function openCookiesModal(profile: BrowserProfileRecord) {
  cookiesTarget.value = profile;
  cookiesOpen.value = true;
}

async function handleInspectStealth(profile: BrowserProfileRecord) {
  await runWithToast(async () => {
    await store.inspectStealth(profile.id, 'iphey');
    return $t('browsers.stealth_inspect_started', { name: profile.name });
  });
}

const browserRowActions = {
  onCookies: openCookiesModal,
  onDelete: openSingleDelete,
  onDuplicate: handleDuplicate,
  onEdit: openEditModal,
  onInspect: openInspectSheet,
  onInspectStealth: handleInspectStealth,
  onProbeProxy: handleProbeRow,
  onSetDefault: handleSetDefault,
  onToggleRun: handleToggleRun,
  onUnbind: handleUnbind,
};

const gridRef = ref<null | OperonVxeGridExpose<BrowserProfileRecord>>(null);
const filterFields = computed(() => createBrowserFilterFields(store.items));
const toggleColumns = computed(() => createBrowserToggleColumns());

const fetchPage = createClientVxeFetcher<BrowserProfileRecord>({
  facetExtractors: createBrowserFacetExtractors(),
  getSource: () => store.items,
  matchesKeyword: (b, q) =>
    b.name.toLowerCase().includes(q) ||
    b.id.toLowerCase().includes(q) ||
    (b.groupName || '').toLowerCase().includes(q) ||
    (b.proxy || '').toLowerCase().includes(q) ||
    (b.activeUrl || '').toLowerCase().includes(q) ||
    (b.activeTitle || '').toLowerCase().includes(q) ||
    (b.debuggingPort ? String(b.debuggingPort) : '').includes(q) ||
    (b.pid ? String(b.pid) : '').includes(q) ||
    (b.fingerprintConfig?.osPlatform || '').toLowerCase().includes(q) ||
    (b.timezone || '').toLowerCase().includes(q) ||
    b.tags.some((t) => t.toLowerCase().includes(q)) ||
    b.extensions.some((ext) => ext.toLowerCase().includes(q)),
  sortExtractors: {
    activity: (b) => b.activeUrl || b.activeTitle || '',
    cpuCores: (b) => b.fingerprintConfig?.hardwareConcurrency ?? 8,
    debuggingPort: (b) => b.debuggingPort ?? 0,
    extensions: (b) => b.extensions.length,
    groupName: (b) => b.groupName || 'default',
    id: (b) => b.id,
    isDefault: (b) => (b.isDefault ? 1 : 0),
    memoryGb: (b) => b.fingerprintConfig?.deviceMemoryGb ?? 16,
    pid: (b) => b.pid ?? 0,
    platform: (b) =>
      (b.fingerprintConfig?.osPlatform || 'windows').toLowerCase(),
    proxy: (b) => b.proxy?.trim() || '',
    status: (b) => (b.isRunning ? 'running' : 'stopped'),
    tags: (b) => b.tags.join(', '),
    timezone: (b) => b.timezone || '',
  },
});

const {
  applyFacetPreset,
  clearAllFilters,
  clearFilterField,
  clearSelection,
  contextMenuEnabled,
  currentPage,
  density,
  facetCounts,
  gridOptions,
  hasCustomColumnOrder,
  infiniteScroll,
  isFiltered,
  maximized,
  onCheckboxChange,
  onMenuClick,
  onScrollBoundary,
  onSortChange,
  pageSize,
  reorderColumns,
  resetColumns,
  searchQuery,
  selectedFilters,
  selectedRows,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  silentRefresh,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<BrowserProfileRecord>({
  columns: toggleColumns,
  createGridOptions: (ctx) => createBrowsersGridOptions(ctx),
  defaultColumnVisibility: DEFAULT_BROWSER_COLUMN_VISIBILITY,
  defaultInfiniteScroll: false,
  defaultPageSize: 10,
  exportFilename: 'operon-browsers',
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createBrowserRowActionGroups(row, browserRowActions, {
      includeToggleRun: true,
      mutating: store.isMutating(row.id) || store.isQueued(row.id),
    }),
  rowKey: 'id',
  storageKey: 'operon:browsers:table:vxe',
});

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: store.loading,
}));

watch(
  () => store.items,
  () => {
    void silentRefresh();
  },
);

function handleCellClick(
  params: VxeTableDefines.CellClickEventParams<BrowserProfileRecord>,
) {
  if (
    params.column?.type === 'checkbox' ||
    params.column?.field === 'actions'
  ) {
    return;
  }
  const target = params.$event?.target as HTMLElement | null | undefined;
  if (target?.closest('button, a, [role="button"], .vxe-cell--checkbox')) {
    return;
  }
  void openInspectSheet(params.row);
}
</script>

<template>
  <Tabs
    v-model="activePanel"
    :unmount-on-hide="true"
    class="flex h-full min-h-0 flex-col"
  >
    <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5">
      <template #header-left>
        <TabsList
          class="flex w-full max-w-full flex-nowrap items-center justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:inline-flex sm:w-fit"
        >
          <TabsTrigger
            value="profiles"
            class="text-ui-label shrink-0 whitespace-nowrap"
          >
            <Globe />
            <span>{{ $t('browsers.cmd_tab_profiles') }}</span>
            <Badge variant="secondary">{{ store.stats.total }}</Badge>
          </TabsTrigger>
          <TabsTrigger
            value="proxies"
            class="text-ui-label shrink-0 whitespace-nowrap"
          >
            <Server />
            <span>{{ $t('browsers.cmd_tab_proxies') }}</span>
            <Badge variant="secondary">{{ proxiesStore.items.length }}</Badge>
          </TabsTrigger>
          <TabsTrigger
            value="drivers"
            class="text-ui-label shrink-0 whitespace-nowrap"
          >
            <Cpu />
            <span>{{ $t('browsers.drivers_btn') }}</span>
            <Badge variant="secondary">{{ installedDriverCount }}</Badge>
          </TabsTrigger>
          <TabsTrigger
            value="trash"
            class="text-ui-label shrink-0 whitespace-nowrap"
          >
            <Trash2 />
            <span>{{ $t('browsers.cmd_tab_trash') }}</span>
          </TabsTrigger>
          <TabsTrigger
            value="activity"
            class="text-ui-label shrink-0 whitespace-nowrap"
          >
            <History />
            <span>{{ $t('browsers.cmd_tab_activity') }}</span>
          </TabsTrigger>
        </TabsList>
      </template>

      <template #header-right>
        <CommandCenterHud
          :batch-progress="batchProgress"
          :batch-total="batchTotal"
          :daemon-healthy="daemon.isHealthy.value"
          :killing-all="store.killingAll"
          :running-count="store.stats.running"
          @kill-all="handleKillAll"
          @new-profile="openCreateModal"
          @open-batch="batchOpen = true"
          @open-settings="settingsOpen = true"
        />
      </template>

      <!-- Loading Skeleton on Initial Heartbeat -->
      <div v-if="daemon.isInitialChecking.value" class="flex flex-col gap-4">
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card v-for="idx in 4" :key="idx" class="border-border p-4">
            <Skeleton class="h-3.5 w-24" />
            <Skeleton class="mt-2 h-6 w-12" />
          </Card>
        </div>
        <Card class="border-border p-4">
          <Skeleton v-for="idx in 4" :key="idx" class="mb-3 h-10 w-full" />
        </Card>
      </div>

      <div v-else class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="flex min-h-0 min-w-0 flex-1 flex-col">
          <TabsContent
            value="profiles"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div
              v-if="launchFailureBanner"
              class="border-destructive/40 bg-destructive/10 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
              data-testid="driver-launch-recovery-banner"
            >
              <div class="flex min-w-0 items-center gap-2">
                <AlertTriangle class="text-destructive size-4 shrink-0" />
                <span class="font-medium">{{
                  launchFailureBanner.profile.name
                }}</span>
                <span class="text-muted-foreground">{{
                  launchFailureBanner.message
                }}</span>
              </div>
              <div class="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  class="h-7 gap-1 px-2 text-xs"
                  data-testid="driver-recovery-retry"
                  @click="handleToggleRun(launchFailureBanner.profile)"
                >
                  <RotateCcw class="size-3" />
                  {{ $t('browsers.driver_retry_btn') }}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  class="h-7 gap-1 px-2 text-xs"
                  data-testid="driver-recovery-open-drivers"
                  @click="
                    () => {
                      activePanel = 'drivers';
                      launchFailureBanner = null;
                    }
                  "
                >
                  <Cpu class="size-3" />
                  {{ $t('browsers.driver_open_drivers_btn') }}
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  class="size-6"
                  @click="launchFailureBanner = null"
                >
                  <X class="size-3.5" />
                </Button>
              </div>
            </div>

            <OperonVxeGrid
              ref="gridRef"
              class="min-h-0 flex-1"
              :maximized="maximized"
              :options="mergedGridOptions"
              @cell-click="handleCellClick"
              @checkbox-change="onCheckboxChange"
              @menu-click="onMenuClick"
              @scroll-boundary="onScrollBoundary"
              @sort-change="onSortChange"
            >
              <template #metrics>
                <BrowsersTableMetrics
                  :selected-filters="selectedFilters"
                  :stats="store.stats"
                  @apply-preset="applyFacetPreset"
                />
              </template>

              <template #toolbar>
                <OperonVxeToolbar
                  :columns="toolbarColumns"
                  :columns-customized="hasCustomColumnOrder"
                  :context-menu-enabled="contextMenuEnabled"
                  :density="density"
                  :facet-counts="facetCounts"
                  :filter-fields="filterFields"
                  :infinite-scroll="infiniteScroll"
                  :loading="store.loading"
                  :maximized="maximized"
                  :on-refresh="
                    daemon.isHealthy.value ? handleRefreshActive : undefined
                  "
                  :on-toggle-context-menu="toggleContextMenu"
                  :on-toggle-infinite-scroll="toggleInfiniteScroll"
                  :on-toggle-maximize="toggleMaximize"
                  :search-placeholder="$t('browsers.search_placeholder')"
                  :search-value="searchQuery"
                  :selected-filters="selectedFilters"
                  @clear-all-filters="clearAllFilters"
                  @clear-filter-field="clearFilterField"
                  @reorder-columns="reorderColumns"
                  @reset-columns="resetColumns"
                  @toggle-column="toggleColumn"
                  @toggle-column-fixed="toggleColumnFixed"
                  @toggle-filter="toggleFilter"
                  @update:density="setDensity"
                  @update:search-value="setSearchQuery"
                >
                  <template #actions-extra>
                    <Button
                      v-if="daemon.isHealthy.value"
                      variant="outline"
                      size="icon-sm"
                      class="text-muted-foreground hover:text-foreground"
                      data-testid="tile-windows-btn"
                      :disabled="store.stats.running === 0"
                      :aria-label="$t('browsers.tile_windows_btn')"
                      :title="$t('browsers.tile_windows_btn')"
                      @click="handleTileWindows"
                    >
                      <LayoutGrid />
                    </Button>
                    <Button
                      v-if="daemon.isHealthy.value"
                      variant="outline"
                      size="icon-sm"
                      class="text-muted-foreground hover:text-foreground"
                      :aria-label="$t('browsers.import_csv')"
                      :title="$t('browsers.import_csv')"
                      @click="importOpen = true"
                    >
                      <Upload />
                    </Button>
                  </template>
                </OperonVxeToolbar>
              </template>

              <template #name="{ row: profile }">
                <button
                  type="button"
                  :title="profile.name"
                  class="text-foreground block max-w-full truncate text-left font-medium hover:underline"
                  @click.stop="openInspectSheet(profile)"
                >
                  {{ profile.name }}
                </button>
              </template>

              <template #status="{ row: profile }">
                <div
                  v-if="store.getLaunchDriverProgress(profile)"
                  class="flex items-center gap-1.5"
                >
                  <Badge variant="outline" class="font-mono text-[11px]">
                    {{
                      $t('browsers.driver_downloading_badge', {
                        percent:
                          store.getLaunchDriverProgress(profile)?.percent ?? 0,
                      })
                    }}
                  </Badge>
                  <button
                    type="button"
                    class="text-destructive text-[11px] hover:underline"
                    @click.stop="
                      handleCancelDriverLaunch(
                        store.getLaunchDriverProgress(profile)!.version,
                      )
                    "
                  >
                    {{ $t('browsers.driver_cancel_btn') }}
                  </button>
                </div>
                <Badge
                  v-else-if="store.isQueued(profile.id)"
                  variant="outline"
                  class="text-muted-foreground font-mono text-[11px]"
                >
                  {{ $t('browsers.queued_badge') }}
                </Badge>
                <Badge v-else-if="profile.isRunning" variant="success">
                  <CheckCircle2 />
                  {{ $t('browsers.running_badge') }}
                </Badge>
                <Badge v-else variant="secondary" class="text-muted-foreground">
                  <span
                    class="bg-muted-foreground/50 size-1.5 rounded-full"
                  ></span>
                  {{ $t('browsers.idle_badge') }}
                </Badge>
              </template>

              <template #activity="{ row: profile }">
                <div
                  v-if="profile.isRunning"
                  :title="formatActivityDisplay(profile).title"
                  class="flex min-w-0 items-center gap-1.5"
                >
                  <Globe class="text-primary size-3.5 shrink-0" />
                  <span class="text-foreground truncate text-ui-label">
                    {{ formatActivityDisplay(profile).label }}
                  </span>
                </div>
                <div
                  v-else-if="formatActivityDisplay(profile).label"
                  :title="formatActivityDisplay(profile).title"
                  class="flex min-w-0 items-center gap-1.5"
                >
                  <History class="text-muted-foreground size-3.5 shrink-0" />
                  <span class="text-muted-foreground truncate text-ui-label">
                    {{ formatActivityDisplay(profile).label }}
                  </span>
                </div>
                <span v-else class="text-muted-foreground">—</span>
              </template>

              <template #lastActivityAt="{ row: profile }">
                <span
                  v-if="profile.lastActivityAt"
                  :title="formatBrowserTimestamp(profile.lastActivityAt)"
                  class="text-ui-caption text-muted-foreground block truncate tabular-nums"
                >
                  {{ formatBrowserTimestamp(profile.lastActivityAt) }}
                </span>
                <span v-else class="text-muted-foreground">—</span>
              </template>

              <template #proxy="{ row: profile }">
                <span
                  v-if="profile.proxy"
                  :title="formatProxyDisplay(profile.proxy)"
                  class="text-ui-caption text-foreground block truncate font-mono"
                >
                  {{ formatProxyDisplay(profile.proxy) }}
                </span>
                <span v-else class="text-muted-foreground">
                  {{ $t('browsers.direct_badge') }}
                </span>
              </template>

              <template #groupName="{ row: profile }">
                <span
                  :title="profile.groupName || 'default'"
                  class="text-muted-foreground block truncate text-ui-label"
                >
                  {{ profile.groupName || 'default' }}
                </span>
              </template>

              <template #platform="{ row: profile }">
                <div
                  class="text-muted-foreground flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Laptop class="size-3.5 shrink-0" />
                  <span class="capitalize">
                    {{ profile.fingerprintConfig?.osPlatform || 'windows' }}
                  </span>
                </div>
              </template>

              <template #id="{ row: profile }">
                <span
                  :title="profile.id"
                  class="text-ui-caption text-muted-foreground block truncate font-mono tabular-nums"
                >
                  {{ profile.id }}
                </span>
              </template>

              <template #debuggingPort="{ row: profile }">
                <span
                  v-if="profile.debuggingPort"
                  class="text-ui-caption text-foreground font-mono tabular-nums"
                >
                  :{{ profile.debuggingPort }}
                </span>
                <span v-else class="text-muted-foreground">—</span>
              </template>

              <template #pid="{ row: profile }">
                <span
                  v-if="profile.pid"
                  class="text-ui-caption text-muted-foreground font-mono tabular-nums"
                >
                  {{ profile.pid }}
                </span>
                <span v-else class="text-muted-foreground">—</span>
              </template>

              <template #cpuCores="{ row: profile }">
                <span
                  class="text-ui-caption text-muted-foreground font-mono tabular-nums"
                >
                  {{ profile.fingerprintConfig?.hardwareConcurrency || 8 }}c
                </span>
              </template>

              <template #memoryGb="{ row: profile }">
                <span
                  class="text-ui-caption text-muted-foreground font-mono tabular-nums"
                >
                  {{ profile.fingerprintConfig?.deviceMemoryGb || 16 }} GB
                </span>
              </template>

              <template #tags="{ row: profile }">
                <span
                  v-if="profile.tags.length > 0"
                  :title="profile.tags.join(', ')"
                  class="text-ui-caption text-muted-foreground block truncate"
                >
                  {{ profile.tags.join(', ') }}
                </span>
                <span v-else class="text-muted-foreground">—</span>
              </template>

              <template #extensions="{ row: profile }">
                <Badge
                  :variant="
                    profile.extensions.length > 0 ? 'outline' : 'secondary'
                  "
                  class="text-ui-caption font-mono tabular-nums"
                >
                  {{ profile.extensions.length }}
                </Badge>
              </template>

              <template #isDefault="{ row: profile }">
                <Badge
                  v-if="profile.isDefault"
                  variant="secondary"
                  class="text-ui-caption"
                >
                  {{ $t('browsers.default_badge') }}
                </Badge>
                <span v-else class="text-muted-foreground">—</span>
              </template>

              <template #timezone="{ row: profile }">
                <span
                  :title="profile.timezone || 'UTC'"
                  class="text-ui-caption text-muted-foreground block truncate"
                >
                  {{ profile.timezone || 'UTC' }}
                </span>
              </template>

              <template #actions="{ row: profile }">
                <div class="flex justify-end" @click.stop>
                  <BrowsersTableRowActions
                    :actions="browserRowActions"
                    :mutating="
                      store.isMutating(profile.id) || store.isQueued(profile.id)
                    "
                    :profile="profile"
                  />
                </div>
              </template>

              <template #empty>
                <EmptyState
                  class="min-h-[200px]"
                  :description="
                    isFiltered
                      ? $t('browsers.empty_filtered_desc')
                      : $t('browsers.empty_description')
                  "
                  :title="
                    isFiltered
                      ? $t('browsers.empty_filtered_title')
                      : $t('browsers.empty_title')
                  "
                />
              </template>

              <template #pagination>
                <OperonVxePagination
                  v-if="!infiniteScroll"
                  :current-page="currentPage"
                  :page-size="pageSize"
                  :page-sizes="[10, 20, 30, 40, 50]"
                  :total="totalRows"
                  @update:current-page="setCurrentPage"
                  @update:page-size="setPageSize"
                />
              </template>
            </OperonVxeGrid>

            <BrowsersTableBulkBar
              :selected-browsers="selectedRows"
              @batch-launch="handleBatchLaunch(selectedRows)"
              @batch-stop="handleBatchStop(selectedRows)"
              @batch-delete="openBatchDelete(selectedRows, clearSelection)"
              @export-csv="handleExportCsv(selectedRows)"
              @clear="clearSelection"
            />
          </TabsContent>

          <TabsContent
            value="drivers"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DriversPanel embedded />
          </TabsContent>

          <TabsContent
            value="proxies"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <ProxiesPanel />
          </TabsContent>

          <TabsContent
            value="trash"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <TrashPanel />
          </TabsContent>

          <TabsContent
            value="activity"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <ActivityPanel @open-profile="openInspectById" />
          </TabsContent>
        </div>
      </div>

      <SecondarySidebarPortal
        :open="secondarySidebar.isOpen.value"
        :title="$t('browsers.cmd_telemetry_btn')"
        @update:open="
          (val) => (val ? secondarySidebar.open() : secondarySidebar.close())
        "
      >
        <SseMissionPanel
          :events="store.scopedLiveEvents"
          :is-mutating="(id) => store.isMutating(id)"
          :last-event-at="store.lastEventAt"
          :running-profiles="runningProfiles"
          :sse-status="store.sseStatus"
          @clear-events="store.clearLiveEvents()"
          @inspect-profile="openInspectSheet"
          @inspect-target-id="openInspectById"
          @stop-profile="handleToggleRun"
        />
      </SecondarySidebarPortal>

      <BrowserFormSheet
        v-model:open="formOpen"
        :target="formTarget"
        @saved="handleFormSaved"
      />
      <BrowserDetailSheet
        v-model:open="detailOpen"
        :profile="store.detailTarget"
        @cookies="
          (profile) => {
            detailOpen = false;
            openCookiesModal(profile);
          }
        "
        @delete="
          (profile) => {
            detailOpen = false;
            openSingleDelete(profile);
          }
        "
        @edit="
          (profile) => {
            detailOpen = false;
            openEditModal(profile);
          }
        "
      />
      <BrowserImportCsvDialog v-model:open="importOpen" />
      <BatchCreateDialog
        v-model:open="batchOpen"
        :presets="store.presets"
        :progress="batchProgress"
        :total="batchTotal"
        @submit="handleCreateBatch"
      />
      <BrowserSettingsSheet
        v-model:open="settingsOpen"
        @saved="pushBellNotification('success', $t('browsers.settings_saved'))"
      />
      <CookiesDialog v-model:open="cookiesOpen" :profile="cookiesTarget" />
      <BrowserDeleteDialog
        v-model:open="deleteOpen"
        :targets="deleteTargets"
        :loading="deleteLoading"
        @confirm="handleConfirmDelete"
      />
    </Page>
  </Tabs>
</template>

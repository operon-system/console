<script lang="ts" setup>
import type {
  CsvColumn,
  OperonVxeGridExpose,
  VxeTableDefines,
} from '@operon/common-ui';

import type { BrowserProfileRecord } from '../api/browsers';

import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { routeLocationKey } from 'vue-router';

import {
  createClientVxeFetcher,
  downloadCsv,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
  useAsyncAction,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useDaemonHeartbeat } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@operon-core/shadcn-ui';

import {
  CheckCircle2,
  Cloud,
  Cpu,
  Globe,
  HardDrive,
  Laptop,
  Radio,
  Server,
  Sparkles,
  Trash2,
  Upload,
} from '@lucide/vue';

import BrowserDeleteDialog from '../components/browsers/browser-delete-dialog.vue';
import BrowserDetailSheet from '../components/browsers/browser-detail-sheet.vue';
import BrowserFormSheet from '../components/browsers/browser-form-sheet.vue';
import BrowserImportCsvDialog from '../components/browsers/browser-import-csv-dialog.vue';
import BrowsersTableBulkBar from '../components/browsers/browsers-table-bulk-bar.vue';
import BrowsersTableMetrics from '../components/browsers/browsers-table-metrics.vue';
import BrowsersTableRowActions from '../components/browsers/browsers-table-row-actions.vue';
import {
  createBrowserFilterFields,
  createBrowserRowActionGroups,
  createBrowsersGridOptions,
  createBrowserToggleColumns,
  resolveBrowserSource,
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

type CenterPanel = 'drivers' | 'live' | 'profiles' | 'proxies' | 'trash';

const store = useBrowsersStore();
const driversStore = useBrowserDriversStore();
const proxiesStore = useProxiesStore();
const daemon = useDaemonHeartbeat({ intervalMs: 5000 });
const { execute: executeAction } = useAsyncAction();
const { execute: executeDelete, isLoading: deleteLoading } = useAsyncAction();
const maybeRoute = inject(routeLocationKey, null);

function resolveInitialPanel(): CenterPanel {
  const queryPanel =
    (typeof maybeRoute?.query?.panel === 'string'
      ? maybeRoute.query.panel
      : new URLSearchParams(window.location.search).get('panel')) || '';
  if (
    queryPanel === 'drivers' ||
    queryPanel === 'live' ||
    queryPanel === 'proxies' ||
    queryPanel === 'trash'
  ) {
    return queryPanel;
  }
  return 'profiles';
}

const activePanel = ref<CenterPanel>(resolveInitialPanel());
const showTelemetryRail = ref(false);

const formOpen = ref(false);
const formTarget = ref<BrowserProfileRecord | null>(null);
const detailOpen = ref(false);
const cookiesOpen = ref(false);
const cookiesTarget = ref<BrowserProfileRecord | null>(null);
const importOpen = ref(false);
const deleteOpen = ref(false);
const deleteTargets = ref<BrowserProfileRecord[]>([]);
let clearSelectionFn: (() => void) | null = null;

const runningProfiles = computed(() =>
  store.items.filter((item) => item.isOnline),
);

const installedDriverCount = computed(
  () => driversStore.drivers.filter((d) => d.installed).length,
);

onMounted(() => {
  store.subscribeEvents();
  if (daemon.isHealthy.value) {
    void store.fetchBrowsers();
    void driversStore.fetchDrivers().catch(() => {});
  }
});

onBeforeUnmount(() => {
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
    if (
      panel === 'drivers' ||
      panel === 'live' ||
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
  }
});

function openCreateModal() {
  formTarget.value = null;
  formOpen.value = true;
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
        toast.success(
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
        toast.success(msg);
      } else {
        toast.warning(msg);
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
  toast.success($t(key, { name }));
}

async function runWithToast(
  action: () => Promise<unknown>,
  fallbackError = $t('browsers.browser_action_failed'),
) {
  await executeAction(action, {
    errorFallback: fallbackError,
    success: (res) => (typeof res === 'string' && res ? res : ''),
    tracking: { action: 'browserAction', view: 'BrowsersView' },
  });
}

async function handleToggleRun(profile: BrowserProfileRecord) {
  await runWithToast(async () => {
    if (profile.isOnline) {
      await store.stopProfile(profile.id);
      return $t('browsers.browser_stopped_profile', {
        name: profile.name,
      });
    }
    await store.launchProfile(profile.id);
    return $t('browsers.browser_started_profile', {
      name: profile.name,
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
  const { started, total } = await store.batchLaunchSelected(rows);
  if (total === 0) {
    toast.warning($t('browsers.browser_batch_all_running'));
    return;
  }
  const msg = $t('browsers.browser_batch_started', {
    count: started,
    total,
  });
  if (started > 0) {
    toast.success(msg);
  } else {
    toast.error(msg);
  }
}

async function handleBatchStop(rows: BrowserProfileRecord[]) {
  if (rows.length === 0) return;
  const { stopped, total } = await store.batchStopSelected(rows);
  if (total === 0) {
    toast.warning($t('browsers.browser_batch_none_running'));
    return;
  }
  const msg = $t('browsers.browser_batch_stopped', {
    count: stopped,
    total,
  });
  if (stopped > 0) {
    toast.success(msg);
  } else {
    toast.error(msg);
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
  toast.success($t('browsers.toast_exported_csv', { count: rows.length }));
}

async function handleAutoDetect() {
  await runWithToast(() => store.autoDetect());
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

async function handleSyncSnapshot(profile: BrowserProfileRecord) {
  await runWithToast(async () => {
    const res = await store.syncSnapshot(profile.id, 'push');
    return res.message || $t('browsers.sync_snapshot_done');
  });
}

async function handleForceUnlock(profile: BrowserProfileRecord) {
  await runWithToast(async () => {
    const res = await store.forceUnlock(profile.id);
    return res.message;
  });
}

const browserRowActions = {
  onCookies: openCookiesModal,
  onDelete: openSingleDelete,
  onDuplicate: handleDuplicate,
  onEdit: openEditModal,
  onForceUnlock: handleForceUnlock,
  onInspect: openInspectSheet,
  onInspectStealth: handleInspectStealth,
  onProbeProxy: handleProbeRow,
  onSetDefault: handleSetDefault,
  onSyncSnapshot: handleSyncSnapshot,
  onToggleRun: handleToggleRun,
  onUnbind: handleUnbind,
};

const gridRef = ref<null | OperonVxeGridExpose<BrowserProfileRecord>>(null);
const filterFields = computed(() => createBrowserFilterFields());
const toggleColumns = computed(() => createBrowserToggleColumns());

const fetchPage = createClientVxeFetcher<BrowserProfileRecord>({
  facetExtractors: {
    platform: (b) =>
      (b.fingerprintConfig?.osPlatform || 'windows').toLowerCase(),
    proxy: (b) => (b.proxy?.trim() ? 'proxied' : 'direct'),
    source: (b) => resolveBrowserSource(b),
    status: (b) => (b.isOnline ? 'online' : 'offline'),
  },
  getSource: () => store.items,
  matchesKeyword: (b, q) =>
    b.name.toLowerCase().includes(q) ||
    b.id.toLowerCase().includes(q) ||
    (b.groupName || '').toLowerCase().includes(q) ||
    (b.proxy || '').toLowerCase().includes(q) ||
    b.tags.some((t) => t.toLowerCase().includes(q)),
  sortExtractors: {
    extensions: (b) => b.extensions.length,
    platform: (b) =>
      (b.fingerprintConfig?.osPlatform || 'windows').toLowerCase(),
    proxy: (b) => b.proxy?.trim() || '',
    source: (b) => resolveBrowserSource(b),
    status: (b) => (b.isOnline ? 'online' : 'offline'),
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
  infiniteScroll,
  isFiltered,
  maximized,
  onCheckboxChange,
  onMenuClick,
  onScrollBoundary,
  onSortChange,
  pageSize,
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
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<BrowserProfileRecord>({
  columns: toggleColumns,
  createGridOptions: (ctx) => createBrowsersGridOptions(ctx),
  defaultInfiniteScroll: false,
  defaultPageSize: 10,
  exportFilename: 'operon-browsers',
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createBrowserRowActionGroups(row, browserRowActions, {
      includeToggleRun: true,
      mutating: store.isMutating(row.id),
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
    <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5 p-4 sm:p-5">
      <template #header-left>
        <TabsList
          class="grid w-full grid-cols-5 sm:inline-flex sm:w-fit sm:grid-cols-none"
        >
          <TabsTrigger value="profiles" class="text-ui-label gap-1.5">
            <Globe class="size-3.5" />
            <span>{{ $t('browsers.cmd_tab_profiles') }}</span>
            <Badge variant="secondary">{{ store.stats.total }}</Badge>
          </TabsTrigger>
          <TabsTrigger value="proxies" class="text-ui-label gap-1.5">
            <Server class="size-3.5" />
            <span>{{ $t('browsers.cmd_tab_proxies') }}</span>
            <Badge variant="secondary">{{ proxiesStore.items.length }}</Badge>
          </TabsTrigger>
          <TabsTrigger value="drivers" class="text-ui-label gap-1.5">
            <Cpu class="size-3.5" />
            <span>{{ $t('browsers.drivers_btn') }}</span>
            <Badge variant="secondary">{{ installedDriverCount }}</Badge>
          </TabsTrigger>
          <TabsTrigger value="trash" class="text-ui-label gap-1.5">
            <Trash2 class="size-3.5" />
            <span>{{ $t('browsers.cmd_tab_trash') }}</span>
          </TabsTrigger>
          <TabsTrigger value="live" class="text-ui-label gap-1.5 xl:hidden">
            <Radio class="size-3.5" />
            <span>{{ $t('browsers.cmd_tab_live') }}</span>
            <Badge variant="secondary">{{ store.liveEvents.length }}</Badge>
          </TabsTrigger>
        </TabsList>
      </template>

      <template #header-right>
        <CommandCenterHud
          :daemon-healthy="daemon.isHealthy.value"
          :killing-all="store.killingAll"
          :running-count="store.stats.running"
          :show-telemetry-rail="showTelemetryRail"
          @kill-all="handleKillAll"
          @new-profile="openCreateModal"
          @toggle-telemetry-rail="showTelemetryRail = !showTelemetryRail"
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

      <div v-else class="flex min-h-0 flex-1 gap-4 overflow-hidden">
        <div class="flex min-h-0 min-w-0 flex-1 flex-col">
          <TabsContent
            value="profiles"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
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
                  @reset-columns="resetColumns"
                  @toggle-column="toggleColumn"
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
                <div class="flex flex-col gap-0.5 py-0.5">
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      class="text-foreground font-medium hover:underline"
                      @click.stop="openInspectSheet(profile)"
                    >
                      {{ profile.name }}
                    </button>
                    <Badge
                      v-if="profile.isDefault"
                      variant="secondary"
                      class="text-ui-caption px-1.5 py-0.5"
                    >
                      {{ $t('browsers.default_badge') }}
                    </Badge>
                  </div>
                  <div
                    class="text-muted-foreground text-ui-caption flex flex-wrap items-center gap-1.5 font-mono tabular-nums"
                  >
                    <span>{{ profile.id }}</span>
                    <span
                      v-if="
                        profile.groupName &&
                        profile.groupName.toLowerCase() !== 'default'
                      "
                    >
                      • {{ profile.groupName }}
                    </span>
                    <Badge
                      v-for="tag in profile.tags.slice(0, 3)"
                      :key="tag"
                      variant="outline"
                      class="text-ui-caption px-1.5 py-0.5 font-sans font-normal"
                    >
                      #{{ tag }}
                    </Badge>
                    <span
                      v-if="profile.tags.length > 3"
                      class="text-ui-caption"
                    >
                      +{{ profile.tags.length - 3 }}
                    </span>
                  </div>
                </div>
              </template>

              <template #source="{ row: profile }">
                <Badge
                  v-if="resolveBrowserSource(profile) === 'cloud'"
                  variant="outline"
                  class="border-primary/30 bg-primary/10 text-primary"
                >
                  <Cloud class="mr-1 size-3" />
                  {{ $t('browsers.source_cloud') }}
                </Badge>
                <Badge
                  v-else
                  variant="secondary"
                  class="text-muted-foreground font-normal"
                >
                  <HardDrive class="mr-1 size-3" />
                  {{ $t('browsers.source_local') }}
                </Badge>
              </template>

              <template #status="{ row: profile }">
                <div class="flex items-center gap-1.5">
                  <Badge
                    v-if="profile.isOnline"
                    variant="outline"
                    class="border-success/30 bg-success/10 text-success"
                  >
                    <CheckCircle2 class="mr-1 size-3" />
                    {{ $t('browsers.running_badge') }}
                  </Badge>
                  <span
                    v-else
                    class="text-muted-foreground inline-flex items-center gap-1.5"
                  >
                    <span
                      class="bg-muted-foreground/50 size-1.5 rounded-full"
                    ></span>
                    {{ $t('browsers.idle_badge') }}
                  </span>
                  <span
                    v-if="profile.debuggingPort"
                    class="text-muted-foreground text-ui-caption font-mono tabular-nums"
                  >
                    :{{ profile.debuggingPort }}
                  </span>
                </div>
              </template>

              <template #platform="{ row: profile }">
                <div class="text-muted-foreground flex items-center gap-1.5">
                  <Laptop class="size-3.5 shrink-0" />
                  <span class="capitalize">
                    {{ profile.fingerprintConfig?.osPlatform || 'windows' }}
                  </span>
                  <span>·</span>
                  <span class="font-mono tabular-nums">
                    {{ profile.fingerprintConfig?.hardwareConcurrency || 8 }}c /
                    {{ profile.fingerprintConfig?.deviceMemoryGb || 16 }}GB
                  </span>
                </div>
              </template>

              <template #proxy="{ row: profile }">
                <span
                  v-if="profile.proxy"
                  class="text-ui-caption text-foreground font-mono"
                >
                  {{ profile.proxy }}
                </span>
                <span v-else class="text-muted-foreground">
                  {{ $t('browsers.direct_badge') }}
                </span>
              </template>

              <template #extensions="{ row: profile }">
                <Badge
                  v-if="profile.extensions.length > 1"
                  variant="outline"
                  class="text-ui-caption font-mono tabular-nums"
                >
                  {{ profile.extensions.length }}
                </Badge>
                <span
                  v-else
                  class="text-muted-foreground font-mono tabular-nums"
                >
                  {{ profile.extensions.length }}
                </span>
              </template>

              <template #actions="{ row: profile }">
                <div class="flex justify-end" @click.stop>
                  <BrowsersTableRowActions
                    :actions="browserRowActions"
                    :mutating="store.isMutating(profile.id)"
                    :profile="profile"
                  />
                </div>
              </template>

              <template #empty>
                <Empty class="min-h-[200px]">
                  <EmptyHeader>
                    <EmptyTitle>
                      {{
                        isFiltered
                          ? $t('browsers.empty_filtered_title')
                          : $t('browsers.empty_title')
                      }}
                    </EmptyTitle>
                    <EmptyDescription>
                      {{
                        isFiltered
                          ? $t('browsers.empty_filtered_desc')
                          : $t('browsers.empty_description')
                      }}
                    </EmptyDescription>
                  </EmptyHeader>
                  <div class="mt-3 flex justify-center">
                    <Button
                      v-if="isFiltered"
                      size="sm"
                      variant="outline"
                      @click="clearAllFilters"
                    >
                      {{ $t('common.table.clearAllFilters') }}
                    </Button>
                    <Button
                      v-else
                      size="sm"
                      variant="outline"
                      @click="handleAutoDetect"
                    >
                      <Sparkles data-icon="inline-start" />
                      <span>{{ $t('browsers.auto_detect') }}</span>
                    </Button>
                  </div>
                </Empty>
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
            value="live"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden xl:hidden"
          >
            <SseMissionPanel
              :events="store.liveEvents"
              :is-mutating="(id) => store.isMutating(id)"
              :last-event-at="store.lastEventAt"
              :running-profiles="runningProfiles"
              :sse-status="store.sseStatus"
              @clear-events="store.clearLiveEvents()"
              @inspect-profile="openInspectSheet"
              @inspect-target-id="openInspectById"
              @stop-profile="handleToggleRun"
            />
          </TabsContent>
        </div>

        <!-- Desktop Live Mission Rail -->
        <aside
          v-if="showTelemetryRail && activePanel !== 'live'"
          class="hidden min-h-0 w-[340px] shrink-0 flex-col xl:flex"
        >
          <SseMissionPanel
            :events="store.liveEvents"
            :is-mutating="(id) => store.isMutating(id)"
            :last-event-at="store.lastEventAt"
            :running-profiles="runningProfiles"
            :sse-status="store.sseStatus"
            @clear-events="store.clearLiveEvents()"
            @inspect-profile="openInspectSheet"
            @inspect-target-id="openInspectById"
            @stop-profile="handleToggleRun"
          />
        </aside>
      </div>

      <BrowserFormSheet
        v-model:open="formOpen"
        :target="formTarget"
        @saved="handleFormSaved"
      />
      <BrowserDetailSheet
        v-model:open="detailOpen"
        :profile="store.detailTarget"
        @edit="
          (profile) => {
            detailOpen = false;
            openEditModal(profile);
          }
        "
      />
      <BrowserImportCsvDialog v-model:open="importOpen" />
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

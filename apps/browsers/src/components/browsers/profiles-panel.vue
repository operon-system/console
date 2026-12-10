<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type {
  BrowserActionsExecutor,
  DriverFailureBannerPayload,
} from '../../composables/use-browser-actions';

import { computed, ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useOperonVxeTable,
} from '@operon/common-ui';

import { Badge, Button, Skeleton } from '@operon-core/shadcn-ui';

import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Globe,
  History,
  Laptop,
  Pencil,
  RotateCcw,
  Upload,
  Wifi,
  X,
} from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowserDriversStore } from '../../stores/browser-drivers';
import { useBrowsersStore } from '../../stores/browsers';
import { useProxiesStore } from '../../stores/proxies';
import {
  createBrowserBulkActionGroups,
  createBrowserSingleActionGroups,
} from './browser-actions';
import BrowsersTableMetrics from './browsers-table-metrics.vue';
import BrowsersTableRowActions from './browsers-table-row-actions.vue';
import {
  buildPoolProxyMap,
  createBrowserFacetExtractors,
  createBrowserFilterFields,
  createBrowsersGridOptions,
  createBrowserToggleColumns,
  DEFAULT_BROWSER_COLUMN_VISIBILITY,
  formatActivityDisplay,
  formatBrowserTimestamp,
  isProfileProxied,
  resolveProfileProxyLabel,
} from './columns';
import GridTeleportPopover from './grid-teleport-popover.vue';

defineOptions({ name: 'ProfilesPanel' });

const props = defineProps<{
  actions: BrowserActionsExecutor;
  failureBanner: DriverFailureBannerPayload | null;
  onRefresh: () => Promise<unknown>;
}>();

const emit = defineEmits<{
  clearFailureBanner: [];
  inspectProfile: [
    profile: BrowserProfileRecord,
    section?: 'activity' | 'fingerprint' | 'network' | 'overview',
  ];
  openDrivers: [];
  openImport: [];
}>();

const store = useBrowsersStore();
const driversStore = useBrowserDriversStore();
const proxiesStore = useProxiesStore();

const runningCdpCount = computed(
  () =>
    store.items.filter(
      (b) => b.isRunning && b.wsUrl && !b.wsUrl.startsWith('zero-port'),
    ).length,
);

const gridRef = ref<null | OperonVxeGridExpose<BrowserProfileRecord>>(null);
const poolProxyMap = computed(() => buildPoolProxyMap(proxiesStore.items));
const filterFields = computed(() =>
  createBrowserFilterFields(store.items, poolProxyMap.value),
);
const toggleColumns = computed(() => createBrowserToggleColumns());

const fetchPage = createClientVxeFetcher<BrowserProfileRecord>({
  facetExtractors: createBrowserFacetExtractors(() => poolProxyMap.value),
  getSource: () => store.items,
  matchesKeyword: (b, q) =>
    b.name.toLowerCase().includes(q) ||
    b.id.toLowerCase().includes(q) ||
    (b.groupName || '').toLowerCase().includes(q) ||
    resolveProfileProxyLabel(b, poolProxyMap.value).toLowerCase().includes(q) ||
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
    proxy: (b) => resolveProfileProxyLabel(b, poolProxyMap.value),
    status: (b) => (b.isRunning ? 'running' : 'stopped'),
    tags: (b) => b.tags.join(', '),
    timezone: (b) => b.timezone || '',
  },
});

const {
  applyFacetPreset,
  bulkActions,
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
  loadedCount,
  loadingMore,
  maximized,
  onCheckboxChange,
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
  bulkActions: ({ clearSelection: clearSel, selectedRows: picked }) =>
    createBrowserBulkActionGroups(picked, props.actions, () => {
      void clearSel();
    }),
  columns: toggleColumns,
  createGridOptions: (ctx) => createBrowsersGridOptions(ctx),
  defaultColumnVisibility: DEFAULT_BROWSER_COLUMN_VISIBILITY,
  defaultPageSize: 10,
  exportFilename: 'operon-browsers',
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createBrowserSingleActionGroups(row, props.actions, {
      mutating: store.isMutating(row.id) || store.isQueued(row.id),
      surface: 'context-menu',
    }),
  rowKey: 'id',
  storageKey: 'operon:browsers:table:vxe',
});

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: store.loading && !store.initialLoading,
}));

let refreshQueued = false;

watch(
  () => store.items,
  () => {
    if (refreshQueued) {
      return;
    }
    refreshQueued = true;
    queueMicrotask(() => {
      refreshQueued = false;
      void silentRefresh();
    });
  },
);

const activityDisplayCache = new WeakMap<
  BrowserProfileRecord,
  ReturnType<typeof formatActivityDisplay>
>();
const timestampFormatCache = new Map<string, string>();

function getRowActivityDisplay(profile: BrowserProfileRecord) {
  let cached = activityDisplayCache.get(profile);
  if (!cached) {
    cached = formatActivityDisplay(profile);
    activityDisplayCache.set(profile, cached);
  }
  return cached;
}

function formatRowTimestamp(raw?: null | string): string {
  const key = raw?.trim();
  if (!key) {
    return '';
  }
  let cached = timestampFormatCache.get(key);
  if (cached === undefined) {
    cached = formatBrowserTimestamp(key);
    if (timestampFormatCache.size >= 500) {
      timestampFormatCache.clear();
    }
    timestampFormatCache.set(key, cached);
  }
  return cached;
}

function getRowProxyLabel(profile: BrowserProfileRecord): string {
  return resolveProfileProxyLabel(profile, poolProxyMap.value);
}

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
  emit('inspectProfile', params.row);
}

async function handleCancelDriverLaunch(version: string) {
  await driversStore.cancelDownload(version);
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <div
      v-if="failureBanner"
      class="border-destructive/40 bg-destructive/10 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
      data-testid="driver-launch-recovery-banner"
    >
      <div class="flex min-w-0 items-center gap-2">
        <AlertTriangle class="text-destructive size-4 shrink-0" />
        <span class="font-medium">{{ failureBanner.profile.name }}</span>
        <span class="text-muted-foreground">{{ failureBanner.message }}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          class="h-7 gap-1 px-2 text-xs"
          data-testid="driver-recovery-retry"
          @click="actions.toggleRun(failureBanner.profile)"
        >
          <RotateCcw class="size-3" />
          {{ $t('browsers.driver_retry_btn') }}
        </Button>
        <template v-if="failureBanner.code === 'PROXY_FAIL_CLOSED'">
          <Button
            v-if="isProfileProxied(failureBanner.profile)"
            type="button"
            size="sm"
            variant="outline"
            class="h-7 gap-1 px-2 text-xs"
            data-testid="proxy-recovery-probe"
            @click="actions.probeProxy(failureBanner.profile)"
          >
            <Wifi class="size-3" />
            {{ $t('browsers.action_probe_proxy') }}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            class="h-7 gap-1 px-2 text-xs"
            data-testid="proxy-recovery-edit"
            @click="
              () => {
                const target = failureBanner?.profile;
                emit('clearFailureBanner');
                if (target) emit('inspectProfile', target, 'network');
              }
            "
          >
            <Pencil class="size-3" />
            {{ $t('browsers.edit_profile_btn') }}
          </Button>
        </template>
        <Button
          v-else
          type="button"
          size="sm"
          variant="outline"
          class="h-7 gap-1 px-2 text-xs"
          data-testid="driver-recovery-open-drivers"
          @click="
            () => {
              emit('openDrivers');
              emit('clearFailureBanner');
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
          @click="emit('clearFailureBanner')"
        >
          <X class="size-3.5" />
        </Button>
      </div>
    </div>

    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :initial-loading="store.initialLoading"
      :maximized="maximized"
      :options="mergedGridOptions"
      @cell-click="handleCellClick"
      @checkbox-change="onCheckboxChange"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #toolbar>
        <OperonVxeToolbar
          :bulk-actions="bulkActions"
          :bulk-label="$t('common.actions')"
          :columns="toolbarColumns"
          :columns-customized="hasCustomColumnOrder"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :infinite-scroll="infiniteScroll"
          :loading="store.loading && !store.initialLoading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-refresh="onRefresh"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('browsers.search_placeholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('common.table.selectedCount', { count: selectedRows.length })
          "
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
          <template #filters-extra>
            <GridTeleportPopover
              :running-cdp-count="runningCdpCount"
              :running-count="store.stats.running"
            />
          </template>

          <template #actions-extra>
            <Button
              variant="outline"
              size="icon-sm"
              class="text-muted-foreground hover:text-foreground"
              :aria-label="$t('browsers.import_csv')"
              :title="$t('browsers.import_csv')"
              @click="emit('openImport')"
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
          @click.stop="emit('inspectProfile', profile)"
        >
          {{ profile.name }}
        </button>
      </template>

      <template #status="{ row: profile }">
        <div
          v-if="profile.isRunning ? null : store.getLaunchDriverProgress(profile)"
          class="flex items-center gap-1.5"
        >
          <Badge variant="outline" class="font-mono text-[11px]">
            {{
              $t('browsers.driver_downloading_badge', {
                percent: store.getLaunchDriverProgress(profile)?.percent ?? 0,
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
          <span class="bg-muted-foreground/50 size-1.5 rounded-full"></span>
          {{ $t('browsers.idle_badge') }}
        </Badge>
      </template>

      <template #activity="{ row: profile }">
        <div
          v-if="profile.isRunning"
          :title="getRowActivityDisplay(profile).title"
          class="flex min-w-0 items-center gap-1.5"
        >
          <Globe class="text-primary size-3.5 shrink-0" />
          <span class="text-foreground truncate text-ui-label">
            {{ getRowActivityDisplay(profile).label }}
          </span>
        </div>
        <div
          v-else-if="getRowActivityDisplay(profile).label"
          :title="getRowActivityDisplay(profile).title"
          class="flex min-w-0 items-center gap-1.5"
        >
          <History class="text-muted-foreground size-3.5 shrink-0" />
          <span class="text-muted-foreground truncate text-ui-label">
            {{ getRowActivityDisplay(profile).label }}
          </span>
        </div>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #lastActivityAt="{ row: profile }">
        <span
          v-if="profile.lastActivityAt"
          :title="formatRowTimestamp(profile.lastActivityAt)"
          class="text-ui-caption text-muted-foreground block truncate tabular-nums"
        >
          {{ formatRowTimestamp(profile.lastActivityAt) }}
        </span>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #proxy="{ row: profile }">
        <Skeleton
          v-if="profile.proxyId && !profile.proxy && proxiesStore.initialLoading"
          class="h-3.5 w-28 rounded-sm"
          data-testid="proxy-cell-skeleton"
        />
        <span
          v-else-if="getRowProxyLabel(profile)"
          :title="getRowProxyLabel(profile)"
          class="text-ui-caption text-foreground block truncate font-mono"
        >
          {{ getRowProxyLabel(profile) }}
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
          :variant="profile.extensions.length > 0 ? 'outline' : 'secondary'"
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

      <template #lang="{ row: profile }">
        <Badge
          v-if="profile.fingerprintConfig?.lang"
          variant="outline"
          class="text-ui-caption font-mono tabular-nums"
        >
          {{ profile.fingerprintConfig.lang }}
        </Badge>
        <span v-else class="text-muted-foreground text-ui-caption">auto</span>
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
            :actions="actions"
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

      <template #footer>
        <BrowsersTableMetrics
          :initial-loading="store.initialLoading"
          :loaded="loadedCount"
          :loading="loadingMore"
          :selected-filters="selectedFilters"
          :stats="store.stats"
          :total="totalRows"
          @apply-preset="applyFacetPreset"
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
  </div>
</template>

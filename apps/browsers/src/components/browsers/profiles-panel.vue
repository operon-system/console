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
  isInteractiveVxeCellTarget,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useOperonVxeTable,
} from '@operon/common-ui';

import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Skeleton,
} from '@operon-core/shadcn-ui';

import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileArchive,
  FileSpreadsheet,
  Folder,
  Globe,
  History,
  Laptop,
  PanelRightOpen,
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
import {
  buildPoolProxyMap,
  createBrowserFacetExtractors,
  createBrowserFilterFields,
  createBrowsersGridOptions,
  createBrowserSortExtractors,
  createBrowserToggleColumns,
  DEFAULT_BROWSER_COLUMN_VISIBILITY,
  formatActivityDisplay,
  formatBrandDisplay,
  formatBrowserTimestamp,
  formatScreenResolution,
  formatStartupFlagsDisplay,
  formatStartupUrlsDisplay,
  formatWebrtcModeLabel,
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
  openImportZip: [];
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

function buildProfileTaxonomySignature(
  items: readonly BrowserProfileRecord[],
): string {
  const parts: string[] = [];
  for (const b of items) {
    const fp = b.fingerprintConfig;
    parts.push(
      `${b.groupName}|${b.tags.join(',')}|${b.extensions.join(',')}|${b.runtimeVersion ?? ''}|${b.proxyId ?? ''}|${b.proxy ?? ''}|${b.timezone ?? ''}|${b.isDefault ? '1' : '0'}|${b.debuggingPort ?? ''}|${b.pid ?? ''}|${fp?.osPlatform ?? ''}|${fp?.osVersion ?? ''}|${fp?.lang ?? ''}|${fp?.webrtcMode ?? ''}|${fp?.noiseLevel ?? ''}|${fp?.hardwareConcurrency ?? ''}|${fp?.deviceMemoryGb ?? ''}|${fp?.screenWidth ?? ''}x${fp?.screenHeight ?? ''}|${fp?.brand ?? ''}`,
    );
  }
  return parts.join('\n');
}

let lastFilterSignature = '';
let cachedFilterFields = createBrowserFilterFields([], new Map());
const filterFields = computed(() => {
  const proxySig = proxiesStore.items
    .map((p) => `${p.id}:${p.protocol}:${p.host}:${p.port}:${p.displayUri}`)
    .join(';');
  const nextSig = `${proxySig}#${buildProfileTaxonomySignature(store.items)}`;
  if (nextSig !== lastFilterSignature) {
    lastFilterSignature = nextSig;
    cachedFilterFields = createBrowserFilterFields(
      store.items,
      poolProxyMap.value,
    );
  }
  return cachedFilterFields;
});
const toggleColumns = computed(() => createBrowserToggleColumns());

let searchHaystackCache = new WeakMap<BrowserProfileRecord, string>();
watch(poolProxyMap, () => {
  searchHaystackCache = new WeakMap();
});

function getProfileSearchHaystack(b: BrowserProfileRecord): string {
  let cached = searchHaystackCache.get(b);
  if (cached === undefined) {
    const fp = b.fingerprintConfig;
    cached = [
      b.name,
      b.id,
      b.groupName,
      resolveProfileProxyLabel(b, poolProxyMap.value),
      b.activeUrl,
      b.activeTitle,
      b.debuggingPort ? String(b.debuggingPort) : '',
      b.pid ? String(b.pid) : '',
      b.proxyForwardPort ? String(b.proxyForwardPort) : '',
      fp?.seed ? String(fp.seed) : '',
      fp?.osPlatform,
      fp?.osVersion,
      fp?.lang,
      fp?.webrtcMode,
      fp?.noiseLevel,
      formatBrandDisplay(b),
      b.userAgent,
      b.runtimeVersion,
      formatStartupUrlsDisplay(b),
      formatStartupFlagsDisplay(b),
      formatScreenResolution(b),
      fp?.acceptLang,
      b.wsUrl,
      b.timezone,
      ...b.tags,
      ...b.extensions,
    ]
      .filter(Boolean)
      .join('\0')
      .toLowerCase();
    searchHaystackCache.set(b, cached);
  }
  return cached;
}

const fetchPage = createClientVxeFetcher<BrowserProfileRecord>({
  facetExtractors: createBrowserFacetExtractors(() => poolProxyMap.value),
  getSource: () => store.items,
  matchesKeyword: (b, q) => getProfileSearchHaystack(b).includes(q),
  sortExtractors: createBrowserSortExtractors(() => poolProxyMap.value),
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
  defaultPageSize: 1000,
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

function isGroupFilterActive(groupName?: null | string): boolean {
  const key = (groupName?.trim() || 'default').toLowerCase();
  return (selectedFilters.groupName ?? []).some(
    (item) => item.toLowerCase() === key,
  );
}

function isTagFilterActive(tag: string): boolean {
  const key = tag.trim().toLowerCase();
  return (selectedFilters.tags ?? []).some(
    (item) => item.toLowerCase() === key,
  );
}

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

function handleCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<BrowserProfileRecord>,
) {
  if (isInteractiveVxeCellTarget(params)) {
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
      @cell-dblclick="handleCellDblclick"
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
            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <Button
                  variant="outline"
                  size="icon-sm"
                  class="text-muted-foreground hover:text-foreground"
                  :aria-label="$t('browsers.import_csv')"
                  :title="$t('browsers.import_csv')"
                  data-testid="profiles-import-menu-btn"
                >
                  <Upload />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="w-48">
                <DropdownMenuItem
                  data-testid="profiles-import-csv-item"
                  @select="emit('openImport')"
                >
                  <FileSpreadsheet class="size-3.5" />
                  <span>{{ $t('browsers.import_csv_menu') }}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  data-testid="profiles-import-zip-item"
                  @select="emit('openImportZip')"
                >
                  <FileArchive class="size-3.5" />
                  <span>{{ $t('browsers.import_zip_menu') }}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </template>
        </OperonVxeToolbar>
      </template>

      <template #name="{ row: profile }">
        <button
          type="button"
          :title="profile.name"
          class="group/name text-foreground flex w-full cursor-pointer items-center justify-between gap-1.5 text-left font-medium hover:underline"
          @click.stop="emit('inspectProfile', profile)"
        >
          <span class="min-w-0 truncate">{{ profile.name }}</span>
          <PanelRightOpen
            class="text-muted-foreground size-3.5 shrink-0 opacity-0 transition-opacity group-hover/name:opacity-80"
          />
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
        <button
          :title="profile.groupName || 'default'"
          :class="
            isGroupFilterActive(profile.groupName)
              ? 'bg-primary/15 text-primary ring-primary/30 ring-1 font-medium'
              : 'text-foreground/85 bg-muted/60 hover:bg-accent'
          "
          class="inline-flex max-w-full items-center gap-1 rounded px-1.5 py-0.5 text-left text-xs transition-colors"
          type="button"
          @click.stop="
            toggleFilter(
              'groupName',
              (profile.groupName?.trim() || 'default').toLowerCase(),
            )
          "
        >
          <Folder class="size-3 shrink-0 opacity-70" />
          <span class="truncate">{{ profile.groupName || 'default' }}</span>
        </button>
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
        <div
          v-if="profile.tags.length > 0"
          class="flex flex-wrap items-center gap-1 overflow-hidden"
        >
          <button
            v-for="tag in profile.tags.slice(0, 2)"
            :key="tag"
            class="inline-flex max-w-[96px] items-center rounded transition-opacity hover:opacity-80"
            type="button"
            @click.stop="toggleFilter('tags', tag.trim().toLowerCase())"
          >
            <Badge
              :variant="isTagFilterActive(tag) ? 'default' : 'secondary'"
              class="h-4.5 max-w-full truncate px-1.5 py-0 text-[11px] font-normal"
            >
              {{ tag }}
            </Badge>
          </button>
          <Badge
            v-if="profile.tags.length > 2"
            :title="profile.tags.slice(2).join(', ')"
            class="h-4.5 shrink-0 px-1 py-0 text-[10px] font-normal tabular-nums"
            variant="outline"
          >
            +{{ profile.tags.length - 2 }}
          </Badge>
        </div>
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

      <template #seed="{ row: profile }">
        <span
          v-if="profile.fingerprintConfig?.seed"
          :title="String(profile.fingerprintConfig.seed)"
          class="text-ui-caption text-muted-foreground block truncate font-mono tabular-nums"
        >
          {{ profile.fingerprintConfig.seed }}
        </span>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #startupUrls="{ row: profile }">
        <span
          v-if="formatStartupUrlsDisplay(profile)"
          :title="formatStartupUrlsDisplay(profile)"
          class="text-ui-caption text-foreground block truncate font-mono"
        >
          {{ formatStartupUrlsDisplay(profile) }}
        </span>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #runtimeVersion="{ row: profile }">
        <Badge
          v-if="profile.runtimeVersion"
          variant="outline"
          class="text-ui-caption font-mono tabular-nums"
        >
          v{{ profile.runtimeVersion }}
        </Badge>
        <span v-else class="text-muted-foreground text-ui-caption">
          {{ $t('browsers.detail_auto') }}
        </span>
      </template>

      <template #osVersion="{ row: profile }">
        <span
          v-if="profile.fingerprintConfig?.osVersion"
          :title="profile.fingerprintConfig.osVersion"
          class="text-ui-caption text-muted-foreground block truncate font-mono tabular-nums"
        >
          {{ profile.fingerprintConfig.osVersion }}
        </span>
        <span v-else class="text-muted-foreground text-ui-caption">
          {{ $t('browsers.detail_auto') }}
        </span>
      </template>

      <template #brand="{ row: profile }">
        <span
          v-if="formatBrandDisplay(profile)"
          :title="formatBrandDisplay(profile)"
          class="text-ui-caption text-muted-foreground block truncate"
        >
          {{ formatBrandDisplay(profile) }}
        </span>
        <span v-else class="text-muted-foreground text-ui-caption">
          {{ $t('browsers.detail_auto') }}
        </span>
      </template>

      <template #userAgent="{ row: profile }">
        <span
          v-if="profile.userAgent"
          :title="profile.userAgent"
          class="text-ui-caption text-muted-foreground block truncate font-mono"
        >
          {{ profile.userAgent }}
        </span>
        <span v-else class="text-muted-foreground text-ui-caption">
          {{ $t('browsers.detail_auto') }}
        </span>
      </template>

      <template #screenResolution="{ row: profile }">
        <span
          v-if="formatScreenResolution(profile)"
          class="text-ui-caption text-muted-foreground font-mono tabular-nums"
        >
          {{ formatScreenResolution(profile) }}
        </span>
        <span v-else class="text-muted-foreground text-ui-caption">
          {{ $t('browsers.detail_auto') }}
        </span>
      </template>

      <template #devicePixelRatio="{ row: profile }">
        <span
          v-if="profile.fingerprintConfig?.devicePixelRatio"
          class="text-ui-caption text-muted-foreground font-mono tabular-nums"
        >
          {{ profile.fingerprintConfig.devicePixelRatio }}x
        </span>
        <span v-else class="text-muted-foreground text-ui-caption">
          {{ $t('browsers.detail_auto') }}
        </span>
      </template>

      <template #acceptLang="{ row: profile }">
        <span
          v-if="profile.fingerprintConfig?.acceptLang"
          :title="profile.fingerprintConfig.acceptLang"
          class="text-ui-caption text-muted-foreground block truncate font-mono"
        >
          {{ profile.fingerprintConfig.acceptLang }}
        </span>
        <span v-else class="text-muted-foreground text-ui-caption">
          {{ $t('browsers.detail_auto') }}
        </span>
      </template>

      <template #webrtcMode="{ row: profile }">
        <Badge
          :variant="
            profile.fingerprintConfig?.webrtcMode ? 'outline' : 'secondary'
          "
          class="text-ui-caption"
        >
          {{ formatWebrtcModeLabel(profile.fingerprintConfig?.webrtcMode) }}
        </Badge>
      </template>

      <template #noiseLevel="{ row: profile }">
        <Badge
          v-if="profile.fingerprintConfig?.noiseLevel"
          variant="outline"
          class="text-ui-caption font-mono"
        >
          {{ profile.fingerprintConfig.noiseLevel }}
        </Badge>
        <span v-else class="text-muted-foreground text-ui-caption">
          {{ $t('browsers.detail_auto') }}
        </span>
      </template>

      <template #startupFlags="{ row: profile }">
        <span
          v-if="formatStartupFlagsDisplay(profile)"
          :title="formatStartupFlagsDisplay(profile)"
          class="text-ui-caption text-muted-foreground block truncate font-mono"
        >
          {{ formatStartupFlagsDisplay(profile) }}
        </span>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #tabCount="{ row: profile }">
        <Badge
          v-if="typeof profile.tabCount === 'number'"
          variant="outline"
          class="text-ui-caption font-mono tabular-nums"
        >
          {{ profile.tabCount }}
        </Badge>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #wsUrl="{ row: profile }">
        <span
          v-if="profile.wsUrl"
          :title="profile.wsUrl"
          class="text-ui-caption text-muted-foreground block truncate font-mono"
        >
          {{ profile.wsUrl }}
        </span>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #proxyForwardPort="{ row: profile }">
        <span
          v-if="profile.proxyForwardPort"
          class="text-ui-caption text-foreground font-mono tabular-nums"
        >
          :{{ profile.proxyForwardPort }}
        </span>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #createdAt="{ row: profile }">
        <span
          v-if="profile.createdAt"
          :title="formatRowTimestamp(profile.createdAt)"
          class="text-ui-caption text-muted-foreground block truncate tabular-nums"
        >
          {{ formatRowTimestamp(profile.createdAt) }}
        </span>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #updatedAt="{ row: profile }">
        <span
          v-if="profile.updatedAt"
          :title="formatRowTimestamp(profile.updatedAt)"
          class="text-ui-caption text-muted-foreground block truncate tabular-nums"
        >
          {{ formatRowTimestamp(profile.updatedAt) }}
        </span>
        <span v-else class="text-muted-foreground">—</span>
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

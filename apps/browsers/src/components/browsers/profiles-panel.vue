<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserActionsExecutor } from '../../composables/use-browser-actions';

import { computed, ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeCard,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useOperonVxeTable,
} from '@operon/common-ui';
import {
  gatewayAuthRequired,
  getActiveGatewayNode,
  setGatewayAuthRequired,
  useGatewayHeartbeat,
  useIsStandalone,
} from '@operon/kernel';

import {
  Badge,
  Button,
  CardDescription,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Skeleton,
} from '@operon-core/shadcn-ui';

import {
  CheckCircle2,
  FileArchive,
  FileSpreadsheet,
  Folder,
  Globe,
  History,
  Laptop,
  PanelRightOpen,
  Plug,
  RefreshCw,
  Upload,
} from '@lucide/vue';

import { isCdpSessionReady } from '../../api/browsers';
import { $t } from '../../locales';
import { useBrowserDriversStore } from '../../stores/browser-drivers';
import { useBrowsersStore } from '../../stores/browsers';
import { useBrowserNotificationStore } from '../../stores/notification';
import { useProxiesStore } from '../../stores/proxies';
import {
  createBrowserBulkActionGroups,
  createBrowserSingleActionGroups,
} from './browser-actions';
import BrowsersTableMetrics from './browsers-table-metrics.vue';
import {
  buildPoolProxyMap,
  createBrowserFacetExtractors,
  createBrowsersGridOptions,
  createBrowserSortExtractors,
  createBrowserToggleColumns,
  DEFAULT_BROWSER_COLUMN_VISIBILITY,
  formatBrandDisplay,
  formatScreenResolution,
  formatStartupFlagsDisplay,
  formatStartupUrlsDisplay,
  formatWebrtcModeLabel,
} from './columns';
import GridTeleportPopover from './grid-teleport-popover.vue';
import ProfileRunButton from './profile-run-button.vue';
import {
  createProfileDisplayCaches,
  createProfilesFilterCache,
  createProfilesSearchCache,
} from './profile-table-helpers';
import {
  formatSessionPillText,
  formatSessionTooltip,
  sessionStatusTone,
} from './session-status-helpers';
import SyncControlPopover from './sync-control-popover.vue';

defineOptions({ name: 'ProfilesPanel' });

const props = defineProps<{
  actions: BrowserActionsExecutor;
  onRefresh: () => Promise<unknown>;
}>();

const emit = defineEmits<{
  inspectProfile: [
    profile: BrowserProfileRecord,
    section?: 'activity' | 'fingerprint' | 'network' | 'overview',
  ];
  openDrivers: [];
  openImport: [];
  openImportZip: [];
}>();

const isStandalone = useIsStandalone();
const gateway = useGatewayHeartbeat({ autoStart: false });
const notificationStore = isStandalone ? useBrowserNotificationStore() : null;
const activeNodeName = computed(() =>
  isStandalone ? getActiveGatewayNode().name : 'Local',
);
const showStandaloneConnect = computed(
  () =>
    isStandalone &&
    (gateway.status.value === 'unreachable' || gatewayAuthRequired.value),
);
const emptyTitle = computed(() => {
  if (showStandaloneConnect.value && !isFiltered.value) {
    return gatewayAuthRequired.value
      ? $t('browsers.empty_auth_title', { name: activeNodeName.value })
      : $t('browsers.empty_disconnected_title', { name: activeNodeName.value });
  }
  return isFiltered.value
    ? $t('browsers.empty_filtered_title')
    : $t('browsers.empty_title');
});
const emptyDescription = computed(() => {
  if (showStandaloneConnect.value && !isFiltered.value) {
    return gatewayAuthRequired.value
      ? $t('browsers.empty_auth_desc')
      : $t('browsers.empty_disconnected_desc');
  }
  return isFiltered.value
    ? $t('browsers.empty_filtered_desc')
    : $t('browsers.empty_description');
});

const store = useBrowsersStore();
const driversStore = useBrowserDriversStore();
const proxiesStore = useProxiesStore();

const runningCdpCount = computed(
  () => store.items.filter((b) => isCdpSessionReady(b)).length,
);

const gridRef = ref<null | OperonVxeGridExpose<BrowserProfileRecord>>(null);
const poolProxyMap = computed(() => buildPoolProxyMap(proxiesStore.items));

const getFilterFields = createProfilesFilterCache();
const filterFields = computed(() =>
  getFilterFields(store.items, proxiesStore.items, poolProxyMap.value),
);
const toggleColumns = computed(() => createBrowserToggleColumns());

const { getHaystack: getProfileSearchHaystack, invalidate: invalidateSearch } =
  createProfilesSearchCache(() => poolProxyMap.value);

const {
  formatRowTimestamp,
  getRowActivityDisplay,
  getRowProxyLabel,
  invalidateProxyLabels,
} = createProfileDisplayCaches(() => poolProxyMap.value);

watch(poolProxyMap, () => {
  invalidateSearch();
  invalidateProxyLabels();
});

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
  isRowSelected,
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
  setViewMode,
  silentRefresh,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toggleRowSelection,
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
  defaultPageSize: 50,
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

const selectedIds = computed(() => selectedRows.value.map((row) => row.id));

const launchProgressById = computed(() => {
  const map = new Map<
    string,
    NonNullable<ReturnType<typeof store.getLaunchDriverProgress>>
  >();
  if (store.mutatingIds.length === 0) {
    return map;
  }
  for (const id of store.mutatingIds) {
    const profile = store.items.find((item) => item.id === id);
    if (!profile || profile.isRunning) continue;
    const prog = store.getLaunchDriverProgress(profile);
    if (prog) {
      map.set(id, prog);
    }
  }
  return map;
});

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
    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :initial-loading="store.initialLoading"
      :is-row-selected="isRowSelected"
      :maximized="maximized"
      :on-toggle-row-selection="toggleRowSelection"
      :options="mergedGridOptions"
      @cell-dblclick="handleCellDblclick"
      @checkbox-change="onCheckboxChange"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #toolbar="{ viewMode: currentViewMode }">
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
          :on-update-view-mode="setViewMode"
          :search-placeholder="$t('browsers.search_placeholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('common.table.selectedCount', { count: selectedRows.length })
          "
          :view-mode="currentViewMode"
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
            <SyncControlPopover :selected-ids="selectedIds" />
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
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    data-testid="profiles-import-csv-item"
                    @select="emit('openImport')"
                  >
                    <FileSpreadsheet />
                    <span>{{ $t('browsers.import_csv_menu') }}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    data-testid="profiles-import-zip-item"
                    @select="emit('openImportZip')"
                  >
                    <FileArchive />
                    <span>{{ $t('browsers.import_zip_menu') }}</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </template>
        </OperonVxeToolbar>
      </template>

      <template #card-item="{ row: profile, selected, toggleSelect }">
        <OperonVxeCard
          interactive
          :on-toggle-select="toggleSelect"
          :select-label="profile.name"
          :selected="selected"
          @click="emit('inspectProfile', profile)"
        >
          <template #header>
            <div class="flex min-w-0 items-center gap-2.5">
              <div
                class="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg"
              >
                <Laptop class="size-4" />
              </div>
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <CardTitle class="truncate text-sm font-semibold">
                  {{ profile.name }}
                </CardTitle>
                <CardDescription class="truncate font-mono text-xs">
                  {{ getRowProxyLabel(profile) || $t('browsers.direct_badge') }}
                </CardDescription>
              </div>
            </div>
          </template>

          <template #content>
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge v-if="profile.isRunning" variant="success">
                <CheckCircle2 />
                {{ $t('browsers.running_badge') }}
              </Badge>
              <Badge
                v-else-if="store.isQueued(profile.id)"
                variant="outline"
                class="text-muted-foreground font-mono text-[11px]"
              >
                {{ $t('browsers.queued_badge') }}
              </Badge>
              <Badge v-else variant="secondary" class="text-muted-foreground">
                {{ $t('browsers.idle_badge') }}
              </Badge>
              <Badge
                as="button"
                type="button"
                :variant="
                  isGroupFilterActive(profile.groupName) ? 'default' : 'outline'
                "
                class="max-w-full cursor-pointer gap-1 truncate font-normal"
                @click.stop="
                  toggleFilter(
                    'groupName',
                    (profile.groupName?.trim() || 'default').toLowerCase(),
                  )
                "
              >
                <Folder class="size-3 shrink-0 opacity-70" />
                <span class="truncate">{{
                  profile.groupName || 'default'
                }}</span>
              </Badge>
              <Badge
                v-for="tag in profile.tags.slice(0, 2)"
                :key="tag"
                as="button"
                type="button"
                :variant="isTagFilterActive(tag) ? 'default' : 'secondary'"
                class="max-w-[100px] cursor-pointer truncate font-normal"
                @click.stop="toggleFilter('tags', tag.trim().toLowerCase())"
              >
                {{ tag }}
              </Badge>
            </div>
            <div
              v-if="profile.sessionChecks && profile.sessionChecks.length > 0"
              class="flex flex-wrap items-center gap-1"
            >
              <span
                v-for="chk in profile.sessionChecks.slice(0, 3)"
                :key="chk.domain"
                :class="sessionStatusTone(chk.statusCode).badgeClass"
                :title="formatSessionTooltip(chk)"
                class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none"
              >
                <span
                  :class="sessionStatusTone(chk.statusCode).dotClass"
                  class="size-1.5 rounded-full"
                ></span>
                {{ formatSessionPillText(chk) }}
              </span>
            </div>
            <div
              class="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums"
            >
              <span class="capitalize">
                {{ profile.fingerprintConfig?.osPlatform || 'windows' }}
              </span>
              <span v-if="profile.lastActivityAt">
                {{ formatRowTimestamp(profile.lastActivityAt) }}
              </span>
            </div>
          </template>

          <template #footer>
            <Button
              size="icon-sm"
              variant="outline"
              class="shrink-0 touch-manipulation"
              :aria-label="profile.name"
              :title="profile.name"
              @click.stop="emit('inspectProfile', profile)"
            >
              <PanelRightOpen />
            </Button>
            <div class="ml-auto flex shrink-0 items-center" @click.stop>
              <ProfileRunButton
                :actions="actions"
                :mutating="
                  store.isMutating(profile.id) || store.isQueued(profile.id)
                "
                :profile="profile"
                size="sm"
              />
            </div>
          </template>
        </OperonVxeCard>
      </template>

      <template #name="{ row: profile }">
        <Button
          type="button"
          variant="link"
          size="sm"
          :title="profile.name"
          class="group/name text-foreground h-auto w-full justify-between gap-1.5 p-0 text-left font-medium"
          @click.stop="emit('inspectProfile', profile)"
        >
          <span class="min-w-0 truncate">{{ profile.name }}</span>
          <PanelRightOpen
            data-icon="inline-end"
            class="text-muted-foreground size-3.5 shrink-0 opacity-0 transition-opacity group-hover/name:opacity-80"
          />
        </Button>
      </template>

      <template #status="{ row: profile }">
        <div
          v-if="!profile.isRunning && launchProgressById.has(profile.id)"
          class="flex items-center gap-1.5"
        >
          <Badge variant="outline" class="font-mono text-[11px]">
            {{
              $t('browsers.driver_downloading_badge', {
                percent: launchProgressById.get(profile.id)?.percent ?? 0,
              })
            }}
          </Badge>
          <Button
            type="button"
            variant="link"
            size="sm"
            class="text-destructive h-auto p-0 text-[11px]"
            @click.stop="
              handleCancelDriverLaunch(
                launchProgressById.get(profile.id)!.version,
              )
            "
          >
            {{ $t('browsers.driver_cancel_btn') }}
          </Button>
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

      <template #sessionChecks="{ row: profile }">
        <div
          v-if="profile.sessionChecks && profile.sessionChecks.length > 0"
          class="flex flex-wrap items-center gap-1"
        >
          <span
            v-for="chk in profile.sessionChecks.slice(0, 3)"
            :key="chk.domain"
            :class="sessionStatusTone(chk.statusCode).badgeClass"
            :title="formatSessionTooltip(chk)"
            class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none"
          >
            <span
              :class="sessionStatusTone(chk.statusCode).dotClass"
              class="size-1.5 rounded-full"
            ></span>
            {{ formatSessionPillText(chk) }}
          </span>
          <span
            v-if="profile.sessionChecks.length > 3"
            class="text-muted-foreground font-mono text-[10px]"
          >
            +{{ profile.sessionChecks.length - 3 }}
          </span>
        </div>
        <span v-else class="text-muted-foreground text-xs">—</span>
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
          v-if="
            profile.proxyId && !profile.proxy && proxiesStore.initialLoading
          "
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
        <Badge
          as="button"
          type="button"
          :title="profile.groupName || 'default'"
          :variant="
            isGroupFilterActive(profile.groupName) ? 'default' : 'secondary'
          "
          class="max-w-full cursor-pointer gap-1 px-1.5 py-0.5 text-left text-xs font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          @click.stop="
            toggleFilter(
              'groupName',
              (profile.groupName?.trim() || 'default').toLowerCase(),
            )
          "
        >
          <Folder class="size-3 shrink-0 opacity-70" />
          <span class="truncate">{{ profile.groupName || 'default' }}</span>
        </Badge>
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
          <Badge
            v-for="tag in profile.tags.slice(0, 2)"
            :key="tag"
            as="button"
            type="button"
            :variant="isTagFilterActive(tag) ? 'default' : 'secondary'"
            class="h-4.5 max-w-[96px] cursor-pointer truncate px-1.5 py-0 text-[11px] font-normal transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @click.stop="toggleFilter('tags', tag.trim().toLowerCase())"
          >
            {{ tag }}
          </Badge>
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
          :description="emptyDescription"
          :title="emptyTitle"
        >
          <div
            v-if="showStandaloneConnect && !isFiltered"
            class="flex flex-wrap items-center justify-center gap-2"
          >
            <Button
              v-if="gatewayAuthRequired"
              size="sm"
              variant="default"
              data-testid="standalone-empty-auth"
              @click="setGatewayAuthRequired(true)"
            >
              <Plug data-icon="inline-start" />
              <span>{{ $t('browsers.empty_auth_cta') }}</span>
            </Button>
            <template v-else>
              <Button
                size="sm"
                variant="default"
                data-testid="standalone-empty-connect"
                @click="notificationStore?.openGatewayDialog('nodes')"
              >
                <Plug data-icon="inline-start" />
                <span>{{ $t('browsers.empty_disconnected_cta') }}</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                :disabled="gateway.isProbing.value"
                data-testid="standalone-empty-retry"
                @click="gateway.checkNow(true)"
              >
                <RefreshCw
                  data-icon="inline-start"
                  :class="gateway.isProbing.value && 'animate-spin'"
                />
                <span>{{ $t('browsers.standalone_retry_btn') }}</span>
              </Button>
            </template>
          </div>
        </EmptyState>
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

<script setup lang="ts">
import type { OperonVxeGridExpose } from '@operon/common-ui';

import type { BrowserActivityLog } from '../../api/browsers';
import type { ActivityRowCallbacks } from './activity-columns';

import { computed, onMounted, ref, watch } from 'vue';

import {
  confirm,
  createClientVxeFetcher,
  downloadCsv,
  EmptyState,
  OperonVxeFooterMetrics,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  TableRowActions,
  useAsyncAction,
  useOperonVxeTable,
} from '@operon/common-ui';

import { Badge, Button } from '@operon-core/shadcn-ui';

import {
  Activity,
  ExternalLink,
  Globe,
  History,
  Play,
  Trash2,
  User,
} from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowserActivityStore } from '../../stores/browser-activity';
import {
  ACTIVITY_CSV_COLUMNS,
  createActivityFilterFields,
  createActivityGridOptions,
  createActivityRowActionGroups,
  createActivityToggleColumns,
  resolveActivityEventMeta,
} from './activity-columns';
import { formatBrowserTimestamp } from './columns';

defineOptions({ name: 'ActivityPanel' });

const emit = defineEmits<{
  openProfile: [browserId: string];
}>();

const store = useBrowserActivityStore();
const { execute } = useAsyncAction();
const gridRef = ref<null | OperonVxeGridExpose<BrowserActivityLog>>(null);

const toggleColumns = computed(() => createActivityToggleColumns());
const filterFields = computed(() =>
  createActivityFilterFields(store.workspaceActivityLogs),
);

const stats = computed(() => {
  const logs = store.workspaceActivityLogs;
  let visits = 0;
  let sessions = 0;
  const profiles = new Set<string>();
  for (const log of logs) {
    profiles.add(log.browserId);
    if (log.eventType === 'page_visit') {
      visits += 1;
    } else if (
      log.eventType === 'session_start' ||
      log.eventType === 'session_stop'
    ) {
      sessions += 1;
    }
  }
  return {
    profiles: profiles.size,
    sessions,
    total: logs.length,
    visits,
  };
});

const rowActions: ActivityRowCallbacks = {
  onClearProfile: (log) => void requestClearProfile(log),
  onDeleteRow: (log) => void handleDeleteIds([log.id]),
  onOpenProfile: (browserId) => emit('openProfile', browserId),
  onOpenUrl: (url) => {
    if (isExternalHttpUrl(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  },
};

const fetchPage = createClientVxeFetcher<BrowserActivityLog>({
  facetExtractors: {
    browserId: (log) => log.browserId,
    eventType: (log) => log.eventType,
  },
  getSource: () => store.workspaceActivityLogs,
  matchesKeyword: (log, q) =>
    (log.browserName || log.browserId).toLowerCase().includes(q) ||
    (log.title || '').toLowerCase().includes(q) ||
    (log.url || '').toLowerCase().includes(q) ||
    (log.detail || '').toLowerCase().includes(q) ||
    log.eventType.toLowerCase().includes(q),
  sortExtractors: {
    browserName: (log) => log.browserName || log.browserId,
    createdAt: (log) => log.createdAt || '',
    eventType: (log) => log.eventType || '',
    tabCount: (log) => log.tabCount ?? 0,
    title: (log) => log.title || '',
    url: (log) => log.url || '',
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
  hasExtraFilters,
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
} = useOperonVxeTable<BrowserActivityLog>({
  bulkActions: ({ selectedRows: picked }) => [
    {
      id: 'activity-danger',
      items: [
        {
          destructive: true,
          icon: Trash2,
          id: 'delete',
          label: $t('browsers.activity_panel_bulk_delete'),
          onSelect: () => void handleDeleteIds(picked.map((r) => r.id)),
        },
      ],
    },
  ],
  columns: toggleColumns,
  createGridOptions: createActivityGridOptions,
  defaultPageSize: 1000,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createActivityRowActionGroups(row, rowActions),
  rowKey: 'id',
  storageKey: 'operon:browser-activity:table:vxe',
});

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: store.workspaceActivityLoading,
}));

watch(
  () => store.workspaceActivityLogs,
  () => {
    void silentRefresh();
  },
);

onMounted(() => {
  void store.fetchWorkspaceActivity().catch(() => {});
});

watch(
  () => store.activeWorkspaceId,
  () => {
    clearSelection();
    void store.fetchWorkspaceActivity().catch(() => {});
  },
);

const footerMetricItems = computed(() => [
  {
    icon: History,
    iconClass: 'text-muted-foreground',
    key: 'all',
    label: $t('browsers.activity_panel_kpi_total'),
    value: stats.value.total,
  },
  {
    columnId: 'eventType',
    filterValue: 'page_visit',
    icon: Globe,
    iconClass: 'text-primary',
    key: 'visits',
    label: $t('browsers.activity_panel_kpi_visits'),
    value: stats.value.visits,
  },
  {
    columnId: 'eventType',
    filterValue: 'session_start',
    icon: Play,
    iconClass: 'text-success',
    key: 'sessions',
    label: $t('browsers.activity_panel_kpi_sessions'),
    value: stats.value.sessions,
  },
  {
    clickable: false,
    icon: User,
    iconClass: 'text-muted-foreground',
    key: 'profiles',
    label: $t('browsers.activity_panel_kpi_profiles'),
    value: stats.value.profiles,
  },
]);

function handleExportCsv(rows: BrowserActivityLog[]) {
  downloadCsv({
    columns: ACTIVITY_CSV_COLUMNS,
    filename: `operon-browser-activity-${new Date().toISOString().slice(0, 10)}.csv`,
    rows,
  });
}

async function handleDeleteIds(ids: number[]) {
  if (ids.length === 0) return;
  const res = await execute(() => store.deleteActivityLogs(ids), {
    errorFallback: $t('browsers.browser_action_failed'),
    success: $t('browsers.activity_panel_deleted_done', { count: ids.length }),
    tracking: { action: 'deleteActivityLogs', view: 'ActivityPanel' },
  });
  if (res.ok) {
    clearSelection();
  }
}

async function requestClearProfile(log: BrowserActivityLog) {
  const name = log.browserName || log.browserId;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const res = await execute(
        () => store.clearWorkspaceActivity(log.browserId),
        {
          errorFallback: $t('browsers.browser_action_failed'),
          success: (payload) =>
            $t('browsers.activity_panel_clear_all_done', {
              count: payload?.deleted ?? 0,
            }),
          tracking: { action: 'clearProfileActivity', view: 'ActivityPanel' },
        },
      );
      return res.ok;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('browsers.detail_activity_clear'),
    content: $t('browsers.activity_panel_clear_profile_desc', { name }),
    icon: 'warning',
    title: $t('browsers.activity_panel_clear_profile_title'),
  }).catch(() => {});
}

async function requestClearWorkspace() {
  if (store.workspaceActivityLogs.length === 0) return;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const res = await execute(() => store.clearWorkspaceActivity(), {
        errorFallback: $t('browsers.browser_action_failed'),
        success: (payload) =>
          $t('browsers.activity_panel_clear_all_done', {
            count: payload?.deleted ?? 0,
          }),
        tracking: { action: 'clearWorkspaceActivity', view: 'ActivityPanel' },
      });
      if (res.ok) {
        clearSelection();
      }
      return res.ok;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('browsers.activity_panel_clear_all'),
    content: $t('browsers.activity_panel_clear_all_desc', {
      count: store.workspaceActivityLogs.length,
    }),
    icon: 'warning',
    title: $t('browsers.activity_panel_clear_all_title'),
  }).catch(() => {});
}

function isExternalHttpUrl(value?: null | string): value is string {
  return Boolean(
    value && (value.startsWith('http://') || value.startsWith('https://')),
  );
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold">
          {{ $t('browsers.activity_panel_title') }}
        </h3>
        <p class="text-muted-foreground text-xs">
          {{ $t('browsers.activity_panel_desc') }}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        class="text-destructive hover:text-destructive h-8 gap-1.5 shadow-none"
        data-testid="activity-clear-all-btn"
        :disabled="
          store.workspaceActivityLoading ||
          store.workspaceActivityLogs.length === 0
        "
        @click="requestClearWorkspace"
      >
        <Trash2 class="size-3.5" />
        <span>{{ $t('browsers.activity_panel_clear_all') }}</span>
      </Button>
    </div>

    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :initial-loading="store.workspaceInitialLoading"
      :maximized="maximized"
      :options="mergedGridOptions"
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
          :has-extra-filters="hasExtraFilters"
          :infinite-scroll="infiniteScroll"
          :loading="
            store.workspaceActivityLoading && !store.workspaceInitialLoading
          "
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-export-csv="() => handleExportCsv(store.workspaceActivityLogs)"
          :on-refresh="
            () => void store.fetchWorkspaceActivity().catch(() => {})
          "
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('browsers.activity_panel_search_ph')"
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
        />
      </template>

      <template #createdAt="{ row }">
        <span
          :title="row.createdAt"
          class="text-muted-foreground font-mono text-xs whitespace-nowrap tabular-nums"
        >
          {{ formatBrowserTimestamp(row.createdAt) || row.createdAt || '-' }}
        </span>
      </template>

      <template #browserName="{ row }">
        <Button
          type="button"
          variant="link"
          size="sm"
          class="text-foreground h-auto max-w-full gap-1.5 truncate p-0 text-left text-xs font-medium"
          @click.stop="emit('openProfile', row.browserId)"
        >
          <User
            data-icon="inline-start"
            class="text-muted-foreground size-3 shrink-0"
          />
          <span class="truncate">{{ row.browserName || row.browserId }}</span>
        </Button>
      </template>

      <template #eventType="{ row }">
        <Badge
          :variant="resolveActivityEventMeta(row.eventType).badgeVariant"
          class="gap-1 text-xs font-normal"
        >
          <component
            :is="resolveActivityEventMeta(row.eventType).icon"
            class="size-3"
          />
          <span>
            {{
              resolveActivityEventMeta(row.eventType).labelKey
                ? $t(resolveActivityEventMeta(row.eventType).labelKey)
                : row.eventType
            }}
          </span>
        </Badge>
      </template>

      <template #title="{ row }">
        <span
          :title="row.title || undefined"
          class="text-foreground block truncate text-xs font-medium"
        >
          {{ row.title || '-' }}
        </span>
      </template>

      <template #url="{ row }">
        <div class="flex items-center gap-1">
          <a
            v-if="isExternalHttpUrl(row.url)"
            :href="row.url"
            target="_blank"
            rel="noopener noreferrer"
            :title="row.url"
            class="text-primary inline-flex max-w-full items-center gap-1 truncate font-mono text-xs hover:underline"
            @click.stop
          >
            <span class="truncate">{{ row.url }}</span>
            <ExternalLink class="size-3 shrink-0" />
          </a>
          <span
            v-else
            :title="row.url || undefined"
            class="text-muted-foreground block truncate font-mono text-xs"
          >
            {{ row.url || '-' }}
          </span>
        </div>
      </template>

      <template #tabCount="{ row }">
        <Badge
          v-if="typeof row.tabCount === 'number'"
          variant="outline"
          class="font-mono text-xs tabular-nums"
        >
          {{ row.tabCount }}
        </Badge>
        <span v-else class="text-muted-foreground text-xs">-</span>
      </template>

      <template #detail="{ row }">
        <span
          :title="row.detail || undefined"
          class="text-muted-foreground block truncate text-xs"
        >
          {{ row.detail || '-' }}
        </span>
      </template>

      <template #actions="{ row }">
        <div class="flex items-center justify-end gap-1" @click.stop>
          <Button
            size="sm"
            variant="ghost"
            class="text-destructive hover:text-destructive h-7 w-7 p-0"
            :aria-label="$t('browsers.activity_panel_delete_row')"
            :title="$t('browsers.activity_panel_delete_row')"
            @click="handleDeleteIds([row.id])"
          >
            <Trash2 class="size-3.5" />
          </Button>
          <TableRowActions
            :groups="createActivityRowActionGroups(row, rowActions)"
            justify="end"
          />
        </div>
      </template>

      <template #empty>
        <EmptyState
          class="py-12"
          :description="
            isFiltered
              ? $t('browsers.activity_panel_empty_filter_desc')
              : $t('browsers.activity_panel_empty_desc')
          "
          :icon="Activity"
          icon-class="size-5"
          :title="$t('browsers.activity_panel_empty')"
        />
      </template>

      <template #footer>
        <OperonVxeFooterMetrics
          :initial-loading="store.workspaceInitialLoading"
          :items="footerMetricItems"
          :loaded="loadedCount"
          :loading="loadingMore"
          :selected-filters="selectedFilters"
          :total="totalRows"
          @apply-preset="applyFacetPreset"
        />
      </template>

      <template #pagination>
        <OperonVxePagination
          v-if="!infiniteScroll"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>
  </div>
</template>

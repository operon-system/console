<script setup lang="ts">
import type {
  OperonVxeGridExpose,
  TableRowActionGroup,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';

import { computed, onMounted, ref, watch } from 'vue';

import {
  confirm,
  createClientVxeFetcher,
  EmptyState,
  OperonVxeCard,
  OperonVxeFooterMetrics,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useAsyncAction,
  useOperonVxeTable,
  VXE_DENSITY_SIZE_MAP,
} from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  CardDescription,
  CardTitle,
  Spinner,
} from '@operon-core/shadcn-ui';

import { RotateCcw, Trash2 } from '@lucide/vue';

import {
  pushBrowserNotification,
  runSettledBatch,
} from '../../composables/batch-runner';
import { $t } from '../../locales';
import { useBrowserTrashStore } from '../../stores/browser-trash';
import { useProxiesStore } from '../../stores/proxies';
import { resolveProfileProxyLabel } from './columns';

defineOptions({ name: 'TrashPanel' });

const kernel = useKernel();
const store = useBrowserTrashStore();
const proxiesStore = useProxiesStore();
const { execute } = useAsyncAction();
const gridRef = ref<null | OperonVxeGridExpose<BrowserProfileRecord>>(null);

const toggleColumns = computed(() => [
  { field: 'name', title: $t('browsers.col_profile') },
  { field: 'proxy', title: $t('browsers.col_proxy') },
  { field: 'deletedAt', title: $t('browsers.trash_deleted_at') },
]);

const fetchPage = createClientVxeFetcher<BrowserProfileRecord>({
  getSource: () => store.trashedItems,
  matchesKeyword: (item, q) =>
    item.name.toLowerCase().includes(q) ||
    item.id.toLowerCase().includes(q) ||
    resolveProfileProxyLabel(item, proxiesStore.items)
      .toLowerCase()
      .includes(q),
  sortExtractors: {
    deletedAt: (item) => item.deletedAt || '',
    name: (item) => item.name,
  },
});

function buildGridOptions(ctx: {
  data: BrowserProfileRecord[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<BrowserProfileRecord> {
  return {
    columns: [
      {
        field: 'name',
        minWidth: 200,
        slots: { default: 'profile' },
        sortable: true,
        title: $t('browsers.col_profile'),
      },
      {
        field: 'proxy',
        minWidth: 160,
        slots: { default: 'proxy' },
        title: $t('browsers.col_proxy'),
      },
      {
        field: 'deletedAt',
        minWidth: 160,
        slots: { default: 'deletedAt' },
        sortable: true,
        title: $t('browsers.trash_deleted_at'),
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('browsers.col_actions'),
        width: 200,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowConfig: { isHover: true, keyField: 'id' },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: { remote: true },
  };
}

function buildRowActions(item: BrowserProfileRecord): TableRowActionGroup[] {
  const busy = store.isMutating(item.id);
  return [
    {
      id: 'primary',
      items: [
        {
          disabled: busy,
          icon: RotateCcw,
          id: 'restore',
          label: $t('browsers.trash_restore_btn'),
          onSelect: () => void handleRestore(item.id, item.name),
        },
      ],
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          disabled: busy,
          icon: Trash2,
          id: 'purge',
          label: $t('browsers.trash_purge_btn'),
          onSelect: () => void requestPurge({ id: item.id, name: item.name }),
        },
      ],
    },
  ];
}

const {
  bulkActions,
  clearSelection,
  contextMenuEnabled,
  currentPage,
  density,
  gridOptions,
  hasCustomColumnOrder,
  infiniteScroll,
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
  toggleInfiniteScroll,
  toggleMaximize,
  toggleRowSelection,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<BrowserProfileRecord>({
  bulkActions: ({ selectedRows: picked }) => [
    {
      id: 'trash-bulk',
      items: [
        {
          icon: RotateCcw,
          id: 'restore',
          label: $t('browsers.trash_restore_btn'),
          onSelect: () => void handleBulkRestore(picked),
        },
        {
          destructive: true,
          icon: Trash2,
          id: 'purge',
          label: $t('browsers.trash_purge_btn'),
          onSelect: () => void handleBulkPurge(picked),
        },
      ],
    },
  ],
  columns: toggleColumns,
  createGridOptions: buildGridOptions,
  defaultPageSize: 1000,
  fetchPage,
  gridRef,
  resolveRowActions: ({ row }) => buildRowActions(row),
  rowKey: 'id',
  storageKey: 'operon:trash:table:vxe',
});

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: store.trashLoading,
}));

watch(
  () => store.trashedItems,
  () => {
    void silentRefresh();
  },
);

onMounted(() => {
  void store.fetchTrash().catch(() => {});
});

watch(
  () => store.activeWorkspaceId,
  () => {
    void store.fetchTrash().catch(() => {});
  },
);

async function handleRestore(id: string, name: string) {
  await execute(() => store.restoreProfile(id), {
    errorFallback: $t('browsers.browser_action_failed'),
    success: $t('browsers.trash_restored_msg', { name }),
    tracking: { action: 'restoreProfile', view: 'TrashPanel' },
  });
}

async function requestPurge(item: { id: string; name: string }) {
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const res = await execute(() => store.purgeProfile(item.id), {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.trash_purged_msg', { name: item.name }),
        tracking: { action: 'purgeProfile', view: 'TrashPanel' },
      });
      return res.ok;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('browsers.trash_purge_btn'),
    content: $t('browsers.trash_purge_confirm_desc', { name: item.name }),
    icon: 'warning',
    title: $t('browsers.trash_purge_confirm_title'),
  }).catch(() => {});
}
async function handleBulkRestore(targets: BrowserProfileRecord[]) {
  if (targets.length === 0) return;
  const summary = await runSettledBatch({
    eligible: targets,
    formatMessage: (done, total) =>
      $t('browsers.trash_bulk_restored_done', { done, total }),
    notify: (severity, msg) =>
      pushBrowserNotification(kernel, severity, msg, '/browsers?panel=trash'),
    runMany: (item) => store.restoreProfile(item.id),
  });
  if (summary.succeeded > 0) {
    await clearSelection();
  }
}

async function handleBulkPurge(targets: BrowserProfileRecord[]) {
  if (targets.length === 0) return;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const summary = await runSettledBatch({
        eligible: targets,
        formatMessage: (done, total) =>
          $t('browsers.trash_bulk_purged_done', { done, total }),
        notify: (severity, msg) =>
          pushBrowserNotification(
            kernel,
            severity,
            msg,
            '/browsers?panel=trash',
          ),
        runMany: (item) => store.purgeProfile(item.id),
      });
      if (summary.succeeded > 0) {
        await clearSelection();
      }
      return summary.succeeded > 0;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('browsers.trash_purge_btn'),
    content: $t('browsers.trash_purge_confirm_desc', {
      name: `${targets.length}`,
    }),
    icon: 'warning',
    title: $t('browsers.trash_purge_confirm_title'),
  }).catch(() => {});
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <div>
      <h3 class="text-sm font-semibold">{{ $t('browsers.trash_title') }}</h3>
      <p class="text-muted-foreground text-xs">
        {{ $t('browsers.trash_desc') }}
      </p>
    </div>

    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :initial-loading="store.initialLoading"
      :is-row-selected="isRowSelected"
      :maximized="maximized"
      :on-toggle-row-selection="toggleRowSelection"
      :options="mergedGridOptions"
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
          :infinite-scroll="infiniteScroll"
          :loading="store.trashLoading && !store.initialLoading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-refresh="() => void store.fetchTrash().catch(() => {})"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :on-update-view-mode="setViewMode"
          :search-placeholder="$t('common.search')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-label="
            $t('common.table.selectedCount', { count: selectedRows.length })
          "
          :view-mode="currentViewMode"
          @reorder-columns="reorderColumns"
          @reset-columns="resetColumns"
          @toggle-column="toggleColumn"
          @toggle-column-fixed="toggleColumnFixed"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        />
      </template>

      <template #card-item="{ row: item, selected, toggleSelect }">
        <OperonVxeCard
          :on-toggle-select="toggleSelect"
          :select-label="item.name"
          :selected="selected"
        >
          <template #header>
            <div class="flex min-w-0 flex-col gap-0.5">
              <CardTitle class="truncate text-sm font-semibold">
                {{ item.name }}
              </CardTitle>
              <CardDescription class="truncate font-mono text-xs">
                {{ item.id }}
              </CardDescription>
            </div>
          </template>

          <template #content>
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" class="font-mono text-xs">
                {{
                  resolveProfileProxyLabel(item, proxiesStore.items) ||
                  $t('browsers.direct_badge')
                }}
              </Badge>
            </div>
            <div class="text-muted-foreground font-mono text-xs tabular-nums">
              {{ item.deletedAt || '—' }}
            </div>
          </template>

          <template #footer>
            <Button
              size="sm"
              variant="outline"
              class="flex-1 touch-manipulation"
              :disabled="store.isMutating(item.id)"
              @click="handleRestore(item.id, item.name)"
            >
              <Spinner
                v-if="store.isMutating(item.id)"
                data-icon="inline-start"
              />
              <RotateCcw v-else data-icon="inline-start" />
              <span>{{ $t('browsers.trash_restore_btn') }}</span>
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              class="text-destructive shrink-0 touch-manipulation"
              :aria-label="$t('browsers.trash_purge_btn')"
              :title="$t('browsers.trash_purge_btn')"
              :disabled="store.isMutating(item.id)"
              @click="requestPurge({ id: item.id, name: item.name })"
            >
              <Trash2 />
            </Button>
          </template>
        </OperonVxeCard>
      </template>

      <template #empty>
        <EmptyState
          class="py-12"
          :icon="Trash2"
          icon-class="size-5"
          :title="$t('browsers.trash_empty')"
        />
      </template>

      <template #profile="{ row: item }">
        <div class="py-0.5 text-xs">
          <div class="font-medium">{{ item.name }}</div>
          <div class="text-muted-foreground font-mono text-xs">
            {{ item.id }}
          </div>
        </div>
      </template>

      <template #proxy="{ row: item }">
        <span class="font-mono text-xs">
          <Badge
            v-if="!resolveProfileProxyLabel(item, proxiesStore.items)"
            variant="outline"
          >
            {{ $t('browsers.direct_badge') }}
          </Badge>
          <span v-else>{{
            resolveProfileProxyLabel(item, proxiesStore.items)
          }}</span>
        </span>
      </template>

      <template #deletedAt="{ row: item }">
        <span class="text-muted-foreground font-mono text-xs">
          {{ item.deletedAt || '-' }}
        </span>
      </template>

      <template #actions="{ row: item }">
        <div class="inline-flex items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant="outline"
            class="h-7 gap-1 px-2"
            :disabled="store.isMutating(item.id)"
            @click="handleRestore(item.id, item.name)"
          >
            <Spinner
              v-if="store.isMutating(item.id)"
              data-icon="inline-start"
            />
            <RotateCcw v-else data-icon="inline-start" />
            <span>{{ $t('browsers.trash_restore_btn') }}</span>
          </Button>
          <Button
            size="sm"
            variant="destructive"
            class="h-7 gap-1 px-2"
            :disabled="store.isMutating(item.id)"
            @click="requestPurge({ id: item.id, name: item.name })"
          >
            <Trash2 data-icon="inline-start" />
            <span>{{ $t('browsers.trash_purge_btn') }}</span>
          </Button>
        </div>
      </template>
      <template #footer>
        <OperonVxeFooterMetrics
          :initial-loading="store.initialLoading"
          :items="[
            {
              icon: Trash2,
              iconClass: 'text-muted-foreground',
              key: 'all',
              label: $t('browsers.cmd_tab_trash'),
              value: store.trashedItems.length,
            },
          ]"
          :loaded="loadedCount"
          :loading="loadingMore"
          :total="totalRows"
        />
      </template>

      <template #pagination>
        <OperonVxePagination
          v-if="!infiniteScroll"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>
  </div>
</template>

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
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useAsyncAction,
  useOperonVxeTable,
  VXE_DENSITY_SIZE_MAP,
} from '@operon/common-ui';

import {
  Badge,
  Button,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@operon-core/shadcn-ui';

import { Loader2, RotateCcw, Trash2 } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'TrashPanel' });

const store = useBrowsersStore();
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
    (item.proxy || '').toLowerCase().includes(q),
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
  clearAllFilters,
  contextMenuEnabled,
  currentPage,
  density,
  gridOptions,
  hasCustomColumnOrder,
  infiniteScroll,
  isFiltered,
  maximized,
  onMenuClick,
  onScrollBoundary,
  onSortChange,
  pageSize,
  reorderColumns,
  resetColumns,
  searchQuery,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  silentRefresh,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleInfiniteScroll,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<BrowserProfileRecord>({
  columns: toggleColumns,
  createGridOptions: buildGridOptions,
  defaultInfiniteScroll: false,
  defaultPageSize: 10,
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
      const res = await execute(
        () => store.removeProfile(item.id, true, true),
        {
          errorFallback: $t('browsers.browser_action_failed'),
          success: $t('browsers.trash_purged_msg', { name: item.name }),
          tracking: { action: 'purgeProfile', view: 'TrashPanel' },
        },
      );
      return res.ok;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('browsers.trash_purge_btn'),
    content: $t('browsers.trash_purge_confirm_desc', { name: item.name }),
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
      :maximized="maximized"
      :options="mergedGridOptions"
      @menu-click="onMenuClick"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #toolbar>
        <OperonVxeToolbar
          :columns="toolbarColumns"
          :columns-customized="hasCustomColumnOrder"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :infinite-scroll="infiniteScroll"
          :loading="store.trashLoading"
          :maximized="maximized"
          :on-refresh="() => void store.fetchTrash().catch(() => {})"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('common.search')"
          :search-value="searchQuery"
          @reorder-columns="reorderColumns"
          @reset-columns="resetColumns"
          @toggle-column="toggleColumn"
          @toggle-column-fixed="toggleColumnFixed"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        />
      </template>

      <template #empty>
        <Empty class="py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Trash2 class="text-muted-foreground size-5" />
            </EmptyMedia>
            <EmptyTitle>{{ $t('browsers.trash_empty') }}</EmptyTitle>
          </EmptyHeader>
          <Button
            v-if="isFiltered"
            variant="outline"
            size="sm"
            class="mt-4"
            @click="clearAllFilters"
          >
            {{ $t('common.reset') }}
          </Button>
        </Empty>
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
          <Badge v-if="!item.proxy" variant="outline">
            {{ $t('browsers.direct_badge') }}
          </Badge>
          <span v-else>{{ item.proxy }}</span>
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
            <Loader2
              v-if="store.isMutating(item.id)"
              data-icon="inline-start"
              class="animate-spin"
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

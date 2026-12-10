<script setup lang="ts">
import type {
  OperonVxeGridExpose,
  TableFilterField,
  TableRowActionGroup,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { PoolProxyRecord } from '../../api/proxies';

import { computed, onMounted, ref, watch } from 'vue';

import {
  confirm,
  createClientVxeFetcher,
  EmptyState,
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
  Field,
  FieldGroup,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Textarea,
} from '@operon-core/shadcn-ui';

import { Globe2, Plus, Trash2, Upload, Wifi } from '@lucide/vue';

import {
  pushBrowserNotification,
  runSettledBatch,
} from '../../composables/batch-runner';
import { $t } from '../../locales';
import { useProxiesStore } from '../../stores/proxies';

defineOptions({ name: 'ProxiesPanel' });

const kernel = useKernel();
const store = useProxiesStore();
const { execute: executeAdd, isLoading: adding } = useAsyncAction();
const { execute: executeBulkImport, isLoading: bulkImporting } =
  useAsyncAction();
const { execute } = useAsyncAction();

const uriInput = ref('');
const nameInput = ref('');
const showBulk = ref(false);
const bulkText = ref('');
const bulkProtocol = ref('socks5');
const gridRef = ref<null | OperonVxeGridExpose<PoolProxyRecord>>(null);

const toggleColumns = computed(() => [
  { field: 'name', title: $t('browsers.col_profile') },
  { field: 'displayUri', title: $t('browsers.col_proxy') },
  { field: 'status', title: $t('browsers.col_status') },
]);

const filterFields = computed<TableFilterField[]>(() => {
  const statuses = [
    ...new Set(store.items.map((px) => px.status).filter(Boolean)),
  ].toSorted();
  if (statuses.length === 0) return [];
  return [
    {
      columnId: 'status',
      options: statuses.map((value) => ({ label: value, value })),
      title: $t('browsers.col_status'),
    },
  ];
});

const fetchPage = createClientVxeFetcher<PoolProxyRecord>({
  facetExtractors: {
    status: (px) => px.status,
  },
  getSource: () => store.items,
  matchesKeyword: (px, q) =>
    (px.name || '').toLowerCase().includes(q) ||
    px.host.toLowerCase().includes(q) ||
    px.displayUri.toLowerCase().includes(q) ||
    px.id.toLowerCase().includes(q) ||
    (px.countryCode || '').toLowerCase().includes(q),
  sortExtractors: {
    displayUri: (px) => px.displayUri,
    name: (px) => px.name || px.host,
    status: (px) => px.status,
  },
});

function buildGridOptions(ctx: {
  data: PoolProxyRecord[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<PoolProxyRecord> {
  return {
    columns: [
      {
        field: 'name',
        minWidth: 180,
        slots: { default: 'profile' },
        sortable: true,
        title: $t('browsers.col_profile'),
      },
      {
        field: 'displayUri',
        minWidth: 200,
        slots: { default: 'proxy' },
        sortable: true,
        title: $t('browsers.col_proxy'),
      },
      {
        field: 'status',
        minWidth: 140,
        slots: { default: 'status' },
        sortable: true,
        title: $t('browsers.col_status'),
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('browsers.col_actions'),
        width: 150,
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

function buildRowActions(px: PoolProxyRecord): TableRowActionGroup[] {
  return [
    {
      id: 'primary',
      items: [
        {
          disabled: store.isMutating(px.id),
          icon: Wifi,
          id: 'probe',
          label: $t('browsers.test_proxy_btn'),
          onSelect: () => void handleProbe(px.id),
        },
      ],
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          disabled: store.isMutating(px.id),
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => void requestDelete(px.id),
        },
      ],
    },
  ];
}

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
} = useOperonVxeTable<PoolProxyRecord>({
  bulkActions: ({ selectedRows: picked }) => [
    {
      id: 'proxy-bulk',
      items: [
        {
          icon: Wifi,
          id: 'probe',
          label: $t('browsers.test_proxy_btn'),
          onSelect: () => void handleBulkProbe(picked),
        },
        {
          destructive: true,
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => void handleBulkDelete(picked),
        },
      ],
    },
  ],
  columns: toggleColumns,
  createGridOptions: buildGridOptions,
  defaultPageSize: 1000,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) => buildRowActions(row),
  rowKey: 'id',
  storageKey: 'operon:proxies:table:vxe',
});

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: store.loading,
}));

const proxyFooterItems = computed(() => {
  const alive = store.items.filter((px) => px.status === 'alive').length;
  const dead = store.items.filter((px) => px.status === 'dead').length;
  return [
    {
      columnId: 'status',
      filterValue: 'alive',
      icon: Wifi,
      iconClass: 'text-success',
      key: 'alive',
      label: 'Alive',
      value: alive,
    },
    {
      columnId: 'status',
      filterValue: 'dead',
      icon: Trash2,
      iconClass: 'text-destructive',
      key: 'dead',
      label: 'Dead',
      value: dead,
    },
  ];
});

watch(
  () => store.items,
  () => {
    void silentRefresh();
  },
);

onMounted(() => {
  void store.fetchProxies().catch(() => {});
});

watch(
  () => store.activeWorkspaceId,
  () => {
    void store.fetchProxies().catch(() => {});
  },
);

async function handleCreate() {
  const clean = uriInput.value.trim();
  if (!clean) return;
  const result = await executeAdd(
    () =>
      store.createProxy({
        name: nameInput.value.trim() || undefined,
        uri: clean,
      }),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: $t('browsers.proxy_added_msg'),
      tracking: { action: 'createProxy', view: 'ProxiesPanel' },
    },
  );
  if (result.ok) {
    uriInput.value = '';
    nameInput.value = '';
  }
}

async function handleBulkImport() {
  if (!bulkText.value.trim()) return;
  const result = await executeBulkImport(
    () => store.batchImport(bulkText.value, bulkProtocol.value),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: (res) =>
        $t('browsers.proxy_bulk_result', { count: res.imported }),
      tracking: { action: 'batchImportProxies', view: 'ProxiesPanel' },
    },
  );
  if (result.ok) {
    bulkText.value = '';
    showBulk.value = false;
  }
}

async function handleProbe(id: string) {
  await execute(
    async () => {
      const updated = await store.probeProxy(id);
      if (updated.status !== 'alive') {
        throw new Error(
          $t('browsers.proxy_dead_msg', {
            error: updated.status || 'unreachable',
          }),
        );
      }
      return updated;
    },
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: (updated) =>
        $t('browsers.proxy_alive_msg', {
          ip: updated.countryCode || updated.host,
          rtt: updated.latencyMs ?? 0,
        }),
      tracking: { action: 'probeProxy', view: 'ProxiesPanel' },
    },
  );
}

async function requestDelete(id: string) {
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const res = await execute(() => store.removeProxy(id), {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.proxy_deleted_msg'),
        tracking: { action: 'removeProxy', view: 'ProxiesPanel' },
      });
      return res.ok;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('common.delete'),
    content: $t('browsers.proxy_delete_confirm_desc'),
    icon: 'warning',
    title: $t('browsers.proxy_delete_confirm_title'),
  }).catch(() => {});
}
async function handleBulkProbe(targets: PoolProxyRecord[]) {
  if (targets.length === 0) return;
  await runSettledBatch<PoolProxyRecord, PoolProxyRecord>({
    eligible: targets,
    formatMessage: (alive, total) =>
      $t('browsers.batch_probe_done', {
        alive,
        dead: total - alive,
        total,
      }),
    isSuccess: (res) => res.status === 'alive',
    notify: (severity, msg) =>
      pushBrowserNotification(kernel, severity, msg, '/browsers?panel=proxies'),
    runMany: (px) => store.probeProxy(px.id),
  });
}

async function handleBulkDelete(targets: PoolProxyRecord[]) {
  if (targets.length === 0) return;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      const summary = await runSettledBatch({
        eligible: targets,
        formatMessage: (done, total) =>
          $t('browsers.proxy_bulk_deleted_done', { done, total }),
        notify: (severity, msg) =>
          pushBrowserNotification(
            kernel,
            severity,
            msg,
            '/browsers?panel=proxies',
          ),
        runMany: (px) => store.removeProxy(px.id),
      });
      if (summary.succeeded > 0) {
        await clearSelection();
      }
      return summary.succeeded > 0;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('common.delete'),
    content: $t('browsers.proxy_delete_confirm_desc'),
    icon: 'warning',
    title: $t('browsers.proxy_delete_confirm_title'),
  }).catch(() => {});
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold">
          {{ $t('browsers.proxy_pool_title') }}
        </h3>
        <p class="text-muted-foreground text-xs">
          {{ $t('browsers.proxy_pool_desc') }}
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        class="h-8"
        @click="showBulk = !showBulk"
      >
        <Upload data-icon="inline-start" />
        <span>{{ $t('browsers.proxy_bulk_btn') }}</span>
      </Button>
    </div>

    <FieldGroup>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <Field class="sm:col-span-3">
          <Input
            v-model="nameInput"
            class="h-9"
            :placeholder="$t('browsers.proxy_name_placeholder')"
          />
        </Field>
        <Field class="sm:col-span-7">
          <Input
            v-model="uriInput"
            class="h-9 font-mono"
            placeholder="socks5://user:pass@1.2.3.4:1080"
          />
        </Field>
        <Button
          size="sm"
          class="h-9 gap-1.5 sm:col-span-2"
          :disabled="adding || !uriInput.trim()"
          @click="handleCreate"
        >
          <Spinner v-if="adding" data-icon="inline-start" />
          <Plus v-else data-icon="inline-start" />
          <span>{{ $t('browsers.proxy_add_btn') }}</span>
        </Button>
      </div>
    </FieldGroup>

    <FieldGroup
      v-if="showBulk"
      class="border-border bg-muted/20 gap-2 rounded-md border p-3"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-medium">
          {{ $t('browsers.proxy_bulk_hint') }}
        </span>
        <Select v-model="bulkProtocol">
          <SelectTrigger class="h-8 w-32 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="socks5">SOCKS5</SelectItem>
              <SelectItem value="http">HTTP</SelectItem>
              <SelectItem value="https">HTTPS</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <Field>
        <Textarea
          v-model="bulkText"
          rows="4"
          class="font-mono text-xs"
          placeholder="1.2.3.4:1080:user:pass&#10;http://user:pass@5.6.7.8:8080"
        />
      </Field>
      <div class="flex justify-end gap-2">
        <Button size="sm" variant="ghost" @click="showBulk = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          size="sm"
          :disabled="bulkImporting || !bulkText.trim()"
          @click="handleBulkImport"
        >
          <Spinner v-if="bulkImporting" data-icon="inline-start" />
          <span>{{ $t('browsers.proxy_bulk_import_confirm') }}</span>
        </Button>
      </div>
    </FieldGroup>

    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :initial-loading="store.initialLoading"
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
          :infinite-scroll="infiniteScroll"
          :loading="store.loading && !store.initialLoading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-refresh="() => void store.fetchProxies().catch(() => {})"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('common.search')"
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

      <template #empty>
        <EmptyState
          class="py-12"
          :icon="Globe2"
          icon-class="size-5"
          :title="$t('browsers.proxy_pool_empty')"
        />
      </template>

      <template #profile="{ row: px }">
        <div class="py-0.5 text-xs">
          <div class="font-medium">{{ px.name || px.host }}</div>
          <div class="text-muted-foreground font-mono text-xs">
            {{ px.id }}
          </div>
        </div>
      </template>

      <template #proxy="{ row: px }">
        <span class="font-mono text-xs">{{ px.displayUri }}</span>
      </template>

      <template #status="{ row: px }">
        <Badge
          :variant="
            px.status === 'alive'
              ? 'success'
              : px.status === 'dead'
                ? 'destructive'
                : 'outline'
          "
        >
          {{ px.status }}
          <template v-if="px.latencyMs !== null && px.latencyMs !== undefined">
            · {{ px.latencyMs }}ms
          </template>
          <template v-if="px.countryCode"> · {{ px.countryCode }} </template>
        </Badge>
      </template>

      <template #actions="{ row: px }">
        <div class="inline-flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="outline"
            class="h-7 gap-1 px-2"
            :disabled="store.isMutating(px.id)"
            @click="handleProbe(px.id)"
          >
            <Spinner v-if="store.isMutating(px.id)" data-icon="inline-start" />
            <Wifi v-else data-icon="inline-start" />
            <span>{{ $t('browsers.test_proxy_btn') }}</span>
          </Button>
          <Button
            size="icon"
            variant="ghost"
            class="text-destructive size-7"
            :disabled="store.isMutating(px.id)"
            @click="requestDelete(px.id)"
          >
            <Trash2 />
          </Button>
        </div>
      </template>
      <template #footer>
        <OperonVxeFooterMetrics
          :initial-loading="store.initialLoading"
          :items="proxyFooterItems"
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
          :page-sizes="[10, 20, 30, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>
  </div>
</template>

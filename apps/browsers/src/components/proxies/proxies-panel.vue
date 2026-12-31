<script setup lang="ts">
import type { OperonVxeGridExpose } from '@operon/common-ui';

import type { PoolProxyRecord } from '../../api/proxies';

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
} from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  CardDescription,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import {
  createProxyBulkActions,
  createProxyFilterFields,
  createProxyFooterItems,
  createProxyGridOptions,
  createProxyRowActions,
  createProxyToggleColumns,
} from './proxies-table-config';

defineOptions({ name: 'ProxiesPanel' });

const kernel = useKernel();
const store = useProxiesStore();
const { execute: executeAdd, isLoading: adding } = useAsyncAction();
const { execute: executeBulkImport, isLoading: bulkImporting } =
  useAsyncAction();
const { execute } = useAsyncAction();

const uriInput = ref('');
const nameInput = ref('');
const showAddDialog = ref(false);
const showBulk = ref(false);
const bulkText = ref('');
const bulkProtocol = ref('socks5');
const gridRef = ref<null | OperonVxeGridExpose<PoolProxyRecord>>(null);

const toggleColumns = computed(() => createProxyToggleColumns());

const filterFields = computed(() => createProxyFilterFields(store.items));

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
} = useOperonVxeTable<PoolProxyRecord>({
  bulkActions: ({ selectedRows: picked }) =>
    createProxyBulkActions(picked, {
      onBulkDelete: (rows) => void handleBulkDelete(rows),
      onBulkProbe: (rows) => void handleBulkProbe(rows),
    }),
  columns: toggleColumns,
  createGridOptions: createProxyGridOptions,
  defaultPageSize: 1000,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createProxyRowActions(row, {
      isMutating: (id) => store.isMutating(id),
      onDelete: (id) => void requestDelete(id),
      onProbe: (id) => void handleProbe(id),
    }),
  rowKey: 'id',
  storageKey: 'operon:proxies:table:vxe',
});

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: store.loading,
}));

const proxyFooterItems = computed(() => createProxyFooterItems(store.items));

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
    showAddDialog.value = false;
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
          :on-update-view-mode="setViewMode"
          :search-placeholder="$t('common.search')"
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
          <template #actions-extra>
            <Button
              size="sm"
              variant="outline"
              :aria-label="$t('browsers.proxy_bulk_btn')"
              :title="$t('browsers.proxy_bulk_btn')"
              @click="showBulk = true"
            >
              <Upload data-icon="inline-start" />
              <span class="hidden sm:inline">{{
                $t('browsers.proxy_bulk_btn')
              }}</span>
            </Button>
            <Button
              size="sm"
              :aria-label="$t('browsers.proxy_add_btn')"
              :title="$t('browsers.proxy_add_btn')"
              @click="showAddDialog = true"
            >
              <Plus data-icon="inline-start" />
              <span class="hidden sm:inline">{{
                $t('browsers.proxy_add_btn')
              }}</span>
            </Button>
          </template>
        </OperonVxeToolbar>
      </template>

      <template #card-item="{ row: px, selected, toggleSelect }">
        <OperonVxeCard
          :on-toggle-select="toggleSelect"
          :select-label="px.name || px.host"
          :selected="selected"
        >
          <template #header>
            <div class="flex min-w-0 flex-col gap-0.5">
              <CardTitle class="truncate text-sm font-semibold">
                {{ px.name || px.host }}
              </CardTitle>
              <CardDescription class="truncate font-mono text-xs">
                {{ px.displayUri }}
              </CardDescription>
            </div>
          </template>

          <template #content>
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge
                as="button"
                type="button"
                :variant="
                  px.status === 'alive'
                    ? 'success'
                    : px.status === 'dead'
                      ? 'destructive'
                      : 'outline'
                "
                class="cursor-pointer"
                @click.stop="toggleFilter('status', px.status)"
              >
                {{ px.status }}
              </Badge>
              <Badge v-if="px.countryCode" variant="secondary">
                {{ px.countryCode }}
              </Badge>
            </div>
            <div
              class="text-muted-foreground flex flex-wrap items-center gap-x-3 text-xs tabular-nums"
            >
              <span v-if="px.latencyMs !== null && px.latencyMs !== undefined">
                {{ px.latencyMs }}ms
              </span>
              <span class="font-mono">{{ px.id }}</span>
            </div>
          </template>

          <template #footer>
            <Button
              size="sm"
              variant="outline"
              class="flex-1 touch-manipulation"
              :disabled="store.isMutating(px.id)"
              @click="handleProbe(px.id)"
            >
              <Spinner
                v-if="store.isMutating(px.id)"
                data-icon="inline-start"
              />
              <Wifi v-else data-icon="inline-start" />
              <span>{{ $t('browsers.test_proxy_btn') }}</span>
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              class="text-destructive shrink-0 touch-manipulation"
              :aria-label="$t('common.delete')"
              :title="$t('common.delete')"
              :disabled="store.isMutating(px.id)"
              @click="requestDelete(px.id)"
            >
              <Trash2 />
            </Button>
          </template>
        </OperonVxeCard>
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

    <Dialog v-model:open="showAddDialog">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{{ $t('browsers.proxy_add_btn') }}</DialogTitle>
          <DialogDescription>
            {{ $t('browsers.proxy_pool_desc') }}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <Input
              v-model="nameInput"
              :placeholder="$t('browsers.proxy_name_placeholder')"
            />
          </Field>
          <Field>
            <Input
              v-model="uriInput"
              class="font-mono"
              placeholder="socks5://user:pass@1.2.3.4:1080"
              @keydown.enter.prevent="handleCreate"
            />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" @click="showAddDialog = false">
            {{ $t('common.cancel') }}
          </Button>
          <Button :disabled="adding || !uriInput.trim()" @click="handleCreate">
            <Spinner v-if="adding" data-icon="inline-start" />
            <Plus v-else data-icon="inline-start" />
            <span>{{ $t('browsers.proxy_add_btn') }}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog v-model:open="showBulk">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{{ $t('browsers.proxy_bulk_btn') }}</DialogTitle>
          <DialogDescription>
            {{ $t('browsers.proxy_bulk_hint') }}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <div class="flex justify-end">
            <Select v-model="bulkProtocol">
              <SelectTrigger class="w-32 text-xs">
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
              rows="5"
              class="font-mono text-xs"
              placeholder="1.2.3.4:1080:user:pass&#10;http://user:pass@5.6.7.8:8080"
            />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" @click="showBulk = false">
            {{ $t('common.cancel') }}
          </Button>
          <Button
            :disabled="bulkImporting || !bulkText.trim()"
            @click="handleBulkImport"
          >
            <Spinner v-if="bulkImporting" data-icon="inline-start" />
            <span>{{ $t('browsers.proxy_bulk_import_confirm') }}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>

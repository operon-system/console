<script lang="ts" setup>
import type { OperonVxeGridExpose, TableFilterField } from '@operon/common-ui';
import type { SecretRow } from '@operon/sdk';

import type { SecretRowCallbacks } from '../components/secrets-columns';

import { computed, onMounted, ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  MetricCard,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
  TableRowActions,
  useClipboard,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { Badge, Button, Card } from '@operon-core/shadcn-ui';

import {
  AlertTriangle,
  Check,
  Copy,
  FolderLock,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
} from '@lucide/vue';

import SecretDeleteDialog from '../components/secret-delete-dialog.vue';
import SecretFormSheet from '../components/secret-form-sheet.vue';
import {
  createSecretRowActionGroups,
  createSecretsGridOptions,
  createSecretToggleColumns,
} from '../components/secrets-columns';
import { $t } from '../locales';
import { useSecretsStore } from '../stores/secrets';

defineOptions({ name: 'SecretsIndexView' });

const store = useSecretsStore();
const kernel = useKernel();
const { copiedField, copyToClipboard } = useClipboard();

const gridRef = ref<null | OperonVxeGridExpose<SecretRow>>(null);
const formOpen = ref(false);
const editingName = ref<null | string>(null);
const deleteOpen = ref(false);
const deletingName = ref<null | string>(null);

function pushToast(severity: 'error' | 'info' | 'success', title: string) {
  if (kernel.notifications?.push) {
    void kernel.notifications.push({
      channels: ['in-app', 'toast'],
      link: '/secrets',
      severity,
      title,
    });
    return;
  }
  kernel.events?.notify(severity, title);
}

function openCreateSheet() {
  editingName.value = null;
  formOpen.value = true;
}

function openEditSheet(row: SecretRow) {
  editingName.value = row.name;
  formOpen.value = true;
}

function openDeleteDialog(row: SecretRow) {
  deletingName.value = row.name;
  deleteOpen.value = true;
}

async function copySecretName(row: SecretRow) {
  await copyToClipboard(row.name, `name:${row.name}`);
}

const rowActions: SecretRowCallbacks = {
  onCopyName: (row) => {
    void copySecretName(row);
  },
  onDelete: openDeleteDialog,
  onUpdate: openEditSheet,
};

const filterFields = computed<TableFilterField[]>(() => []);
const toggleColumns = createSecretToggleColumns();

const fetchPage = createClientVxeFetcher<SecretRow>({
  getSource: () => store.items,
  matchesKeyword: (row, q) => row.name.toLowerCase().includes(q),
  sortExtractors: {
    name: (row) => row.name,
  },
});

const {
  clearAllFilters,
  clearFilterField,
  contextMenuEnabled,
  currentPage,
  density,
  facetCounts,
  gridOptions,
  hasCustomColumnOrder,
  hasExtraFilters,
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
  selectedFilters,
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
} = useOperonVxeTable<SecretRow>({
  columns: toggleColumns,
  createGridOptions: (ctx) => createSecretsGridOptions(ctx),
  defaultInfiniteScroll: false,
  defaultPageSize: 10,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) => createSecretRowActionGroups(row, rowActions),
  rowKey: 'name',
  storageKey: 'operon:secrets:table:vxe',
});

watch(
  () => store.items,
  () => {
    void silentRefresh();
  },
);

async function refreshAll() {
  try {
    await store.fetchAll();
  } catch {
    // store.error captures load failure for the inline banner
  }
}

function handleSaved(name: string, message: string) {
  pushToast('success', message || $t('secrets.toast_saved', { name }));
}

function handleDeleted(name: string, message: string) {
  pushToast('success', message || $t('secrets.toast_deleted', { name }));
}

onMounted(() => {
  void refreshAll();
});
</script>

<template>
  <Page scrollable content-class="gap-4">
    <template #header-left>
      <Badge variant="outline" class="border-border text-muted-foreground gap-1">
        <ShieldCheck class="text-success size-3.5" />
        <span>AES-256-GCM</span>
      </Badge>
    </template>

    <template #header-actions>
      <Button
        variant="outline"
        size="sm"
        class="h-8 shadow-none"
        :disabled="store.loading"
        @click="refreshAll"
      >
        <RefreshCw
          data-icon="inline-start"
          :class="{ 'animate-spin': store.loading }"
        />
        <span>{{ $t('common.refresh') }}</span>
      </Button>
      <Button size="sm" class="h-8 shadow-2xs" @click="openCreateSheet">
        <Plus data-icon="inline-start" />
        <span>{{ $t('secrets.add_btn') }}</span>
      </Button>
    </template>

    <div
      v-if="store.error"
      class="border-destructive/40 bg-destructive/10 text-destructive flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm"
    >
      <div class="flex items-center gap-2">
        <AlertTriangle class="size-4 shrink-0" />
        <span>{{ store.error }}</span>
      </div>
      <Button variant="outline" size="sm" @click="refreshAll">
        {{ $t('common.refresh') }}
      </Button>
    </div>

    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :maximized="maximized"
      :options="gridOptions"
      @menu-click="onMenuClick"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #metrics>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MetricCard
            :icon="KeyRound"
            icon-class="text-success"
            :label="$t('secrets.metric_count')"
            :subtext="$t('secrets.metric_count_sub')"
            tone="emerald"
            :value="store.count"
          />

          <Card class="border-border flex flex-col justify-between p-4 shadow-none">
            <div class="flex items-center justify-between gap-2">
              <span class="text-muted-foreground text-xs font-medium">
                {{ $t('secrets.metric_store_path') }}
              </span>
              <FolderLock class="text-muted-foreground size-4" />
            </div>
            <div class="mt-2 flex items-center justify-between gap-2">
              <code
                class="text-foreground truncate font-mono text-xs"
                :title="store.storePath"
              >
                {{ store.storePath || '—' }}
              </code>
              <Button
                v-if="store.storePath"
                type="button"
                variant="ghost"
                size="icon"
                class="size-7 shrink-0"
                :aria-label="$t('secrets.copy_store_path')"
                @click="copyToClipboard(store.storePath, 'store_path')"
              >
                <Check v-if="copiedField === 'store_path'" class="text-success size-3.5" />
                <Copy v-else class="size-3.5" />
              </Button>
            </div>
          </Card>
        </div>
      </template>

      <template #toolbar>
        <OperonVxeToolbar
          :columns="toolbarColumns"
          :columns-customized="hasCustomColumnOrder"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :has-extra-filters="hasExtraFilters"
          :infinite-scroll="infiniteScroll"
          :loading="store.loading"
          :maximized="maximized"
          :on-refresh="refreshAll"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('secrets.search_placeholder')"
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
        />
      </template>

      <template #name="{ row }">
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="group/name hover:bg-muted inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 font-mono text-xs font-medium transition-colors"
            :title="$t('secrets.action_copy_name')"
            @click.stop="copySecretName(row)"
          >
            <span>{{ row.name }}</span>
            <Check
              v-if="copiedField === `name:${row.name}`"
              class="text-success size-3"
            />
            <Copy
              v-else
              class="size-3 opacity-0 transition-opacity group-hover/name:opacity-70"
            />
          </button>
        </div>
      </template>

      <template #value>
        <div class="flex items-center gap-2">
          <span class="text-muted-foreground font-mono text-xs tracking-widest">
            ••••••••
          </span>
          <Badge variant="outline" class="text-[11px] font-normal">
            {{ $t('secrets.value_encrypted_badge') }}
          </Badge>
        </div>
      </template>

      <template #actions="{ row }">
        <div class="flex justify-end" @click.stop>
          <TableRowActions
            :groups="createSecretRowActionGroups(row, rowActions)"
            justify="end"
          />
        </div>
      </template>

      <template #empty>
        <EmptyState
          class="min-h-[200px]"
          :description="
            isFiltered
              ? $t('secrets.empty_filter_desc')
              : $t('secrets.empty_all_desc')
          "
          :title="
            isFiltered
              ? $t('secrets.empty_filter_title')
              : $t('secrets.empty_all_title')
          "
        >
          <Button
            v-if="isFiltered"
            variant="outline"
            size="sm"
            @click="clearAllFilters"
          >
            {{ $t('secrets.clear_filters') }}
          </Button>
          <Button v-else size="sm" @click="openCreateSheet">
            <Plus data-icon="inline-start" />
            <span>{{ $t('secrets.add_btn') }}</span>
          </Button>
        </EmptyState>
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

    <SecretFormSheet
      v-model:open="formOpen"
      :target-name="editingName"
      @saved="handleSaved"
    />

    <SecretDeleteDialog
      v-model:open="deleteOpen"
      :target-name="deletingName"
      @deleted="handleDeleted"
    />
  </Page>
</template>

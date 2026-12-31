<script lang="ts" setup>
import type { FooterMetricItem, OperonVxeGridExpose } from '@operon/common-ui';
import type { AccessTokenRecord } from '@operon/sdk';

import type { AccessTokenRowCallbacks } from '../components/access-tokens-columns';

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
  Page,
  TableRowActions,
  useClipboard,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  CardDescription,
  CardTitle,
} from '@operon-core/shadcn-ui';

import { Ban, Check, CheckCircle2, Copy, Key, Plus } from '@lucide/vue';

import {
  createAccessTokenFilterFields,
  createAccessTokenRowActionGroups,
  createAccessTokensGridOptions,
  createAccessTokenToggleColumns,
  TOKEN_STATUS_MAP,
} from '../components/access-tokens-columns';
import TokenConfirmDialog from '../components/token-confirm-dialog.vue';
import TokenCreateSheet from '../components/token-create-sheet.vue';
import { $t } from '../locales';
import { useAccessTokensStore } from '../stores/access-tokens';

defineOptions({ name: 'AccessTokensIndexView' });

const store = useAccessTokensStore();
const kernel = useKernel();
const { copiedField, copyToClipboard } = useClipboard();

const gridRef = ref<null | OperonVxeGridExpose<AccessTokenRecord>>(null);
const createOpen = ref(false);
const createMounted = ref(false);
watch(
  createOpen,
  (isOpen) => {
    if (isOpen) createMounted.value = true;
  },
  { flush: 'sync' },
);
const confirmOpen = ref(false);
const confirmAction = ref<'delete' | 'revoke'>('revoke');
const confirmTarget = ref<AccessTokenRecord | null>(null);

function pushToast(severity: 'error' | 'info' | 'success', title: string) {
  if (kernel.notifications?.push) {
    void kernel.notifications.push({
      channels: ['in-app', 'toast'],
      link: '/access-tokens',
      severity,
      title,
    });
    return;
  }
  kernel.events?.notify(severity, title);
}

function formatDate(raw: null | string | undefined): string {
  if (!raw) return '—';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString();
}

function openRevokeDialog(row: AccessTokenRecord) {
  confirmAction.value = 'revoke';
  confirmTarget.value = row;
  confirmOpen.value = true;
}

function openDeleteDialog(row: AccessTokenRecord) {
  confirmAction.value = 'delete';
  confirmTarget.value = row;
  confirmOpen.value = true;
}

async function copyPrefix(row: AccessTokenRecord) {
  await copyToClipboard(row.tokenPrefix, `prefix:${row.id}`);
}

const rowActions: AccessTokenRowCallbacks = {
  onCopyPrefix: (row) => {
    void copyPrefix(row);
  },
  onDelete: openDeleteDialog,
  onRevoke: openRevokeDialog,
};

const filterFields = computed(() => createAccessTokenFilterFields());
const toggleColumns = createAccessTokenToggleColumns();

const fetchPage = createClientVxeFetcher<AccessTokenRecord>({
  facetExtractors: {
    status: (row) => row.status,
  },
  getSource: () => store.items,
  matchesKeyword: (row, q) =>
    row.name.toLowerCase().includes(q) ||
    row.tokenPrefix.toLowerCase().includes(q) ||
    row.id.toLowerCase().includes(q),
  sortExtractors: {
    createdAt: (row) => row.createdAt,
    expiresAt: (row) => row.expiresAt || '',
    lastUsedAt: (row) => row.lastUsedAt || '',
    name: (row) => row.name,
    status: (row) => row.status,
    tokenPrefix: (row) => row.tokenPrefix,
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
} = useOperonVxeTable<AccessTokenRecord>({
  bulkActions: ({ selectedRows: picked }) => {
    const revocable = picked.filter((t) => t.status === 'active');
    return [
      {
        id: 'token-bulk',
        items: [
          ...(revocable.length > 0
            ? [
                {
                  id: 'revoke',
                  label: `${$t('access-tokens.action_revoke')} (${revocable.length})`,
                  onSelect: () => void handleBulkRevoke(revocable),
                },
              ]
            : []),
          {
            destructive: true,
            id: 'delete',
            label: `${$t('common.delete')} (${picked.length})`,
            onSelect: () => void handleBulkDelete(picked),
          },
        ],
      },
    ];
  },
  columns: toggleColumns,
  createGridOptions: (ctx) => createAccessTokensGridOptions(ctx),
  defaultPageSize: 10,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createAccessTokenRowActionGroups(row, rowActions),
  rowKey: 'id',
  storageKey: 'operon:access-tokens:table:vxe',
});

const footerMetrics = computed<FooterMetricItem[]>(() => [
  {
    icon: Key,
    iconClass: 'text-muted-foreground',
    key: 'all',
    label: $t('access-tokens.kpi_total'),
    hint: `${store.stats.active}/${store.stats.total}`,
    value: store.stats.total,
  },
  {
    columnId: 'status',
    filterValue: 'active',
    icon: CheckCircle2,
    iconClass: 'text-success',
    key: 'active',
    label: $t('access-tokens.kpi_active'),
    hint: $t('access-tokens.kpi_active_sub'),
    value: store.stats.active,
  },
  {
    columnId: 'status',
    filterValue: 'revoked',
    icon: Ban,
    iconClass: 'text-muted-foreground',
    key: 'revoked',
    label: $t('access-tokens.kpi_revoked'),
    hint: `${store.stats.expired} ${$t('access-tokens.status_expired').toLowerCase()}`,
    value: store.stats.revoked,
  },
]);

watch(
  () => store.items,
  () => {
    void silentRefresh();
  },
);

watch(
  () => store.error,
  (message) => {
    if (!message) return;
    if (kernel.notifications?.push) {
      void kernel.notifications.push({
        channels: ['in-app', 'toast'],
        id: 'access-tokens-load-error',
        link: '/access-tokens',
        severity: 'error',
        title: message,
      });
      return;
    }
    kernel.events?.notify('error', message);
  },
);

async function refreshAll() {
  try {
    await store.fetchAll();
  } catch {
    // store.error routes to the notification bell and empty-state retry
  }
}

function handleConfirmed(action: 'delete' | 'revoke', name: string) {
  pushToast(
    'success',
    action === 'revoke'
      ? $t('access-tokens.toast_revoked', { name })
      : $t('access-tokens.toast_deleted', { name }),
  );
}

async function handleBulkRevoke(targets: AccessTokenRecord[]) {
  if (targets.length === 0) return;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      await Promise.allSettled(targets.map((t) => store.revokeToken(t.id)));
      await clearSelection();
      pushToast(
        'success',
        `${$t('access-tokens.action_revoke')} (${targets.length})`,
      );
      return true;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('access-tokens.action_revoke'),
    content: $t('access-tokens.revoke_desc', { name: `${targets.length}` }),
    icon: 'warning',
    title: $t('access-tokens.revoke_title'),
  }).catch(() => {});
}

async function handleBulkDelete(targets: AccessTokenRecord[]) {
  if (targets.length === 0) return;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      await Promise.allSettled(targets.map((t) => store.deleteToken(t.id)));
      await clearSelection();
      pushToast('success', `${$t('common.delete')} (${targets.length})`);
      return true;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('common.delete'),
    content: $t('access-tokens.delete_desc', { name: `${targets.length}` }),
    icon: 'warning',
    title: $t('access-tokens.delete_title'),
  }).catch(() => {});
}

onMounted(() => {
  void refreshAll();
});
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5">
    <template #header-left>
      <Badge
        variant="outline"
        class="border-border text-muted-foreground gap-1"
      >
        <Key class="text-primary size-3.5" />
        <span>Bearer opn_tok_</span>
      </Badge>
    </template>

    <template #header-right>
      <Button size="sm" @click="createOpen = true">
        <Plus data-icon="inline-start" />
        <span>{{ $t('access-tokens.generate_btn') }}</span>
      </Button>
    </template>

    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :is-row-selected="isRowSelected"
      :maximized="maximized"
      :on-toggle-row-selection="toggleRowSelection"
      :options="gridOptions"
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
          :has-extra-filters="hasExtraFilters"
          :infinite-scroll="infiniteScroll"
          :loading="store.loading"
          :maximized="maximized"
          :on-refresh="refreshAll"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :on-update-view-mode="setViewMode"
          :search-placeholder="$t('access-tokens.search_placeholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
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
        />
      </template>

      <template #card-item="{ row, selected, toggleSelect }">
        <OperonVxeCard
          :on-toggle-select="toggleSelect"
          :select-label="row.name"
          :selected="selected"
        >
          <template #header>
            <div class="flex min-w-0 flex-col gap-0.5">
              <CardTitle class="truncate text-sm font-semibold">
                {{ row.name }}
              </CardTitle>
              <CardDescription class="truncate font-mono text-xs">
                {{ row.tokenPrefix }}...
              </CardDescription>
            </div>
          </template>

          <template #content>
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge
                as="button"
                type="button"
                :variant="
                  TOKEN_STATUS_MAP.get(row.status)?.badgeVariant ?? 'outline'
                "
                class="cursor-pointer gap-1 font-normal"
                @click.stop="toggleFilter('status', row.status)"
              >
                <component
                  :is="TOKEN_STATUS_MAP.get(row.status)?.icon"
                  v-if="TOKEN_STATUS_MAP.get(row.status)?.icon"
                  class="size-3"
                />
                <span>
                  {{
                    TOKEN_STATUS_MAP.get(row.status)?.labelKey
                      ? $t(TOKEN_STATUS_MAP.get(row.status)?.labelKey ?? '')
                      : row.status
                  }}
                </span>
              </Badge>
            </div>
            <div
              class="text-muted-foreground flex flex-wrap items-center gap-x-3 text-xs tabular-nums"
            >
              <span>
                {{
                  row.expiresAt
                    ? formatDate(row.expiresAt)
                    : $t('access-tokens.exp_never')
                }}
              </span>
            </div>
          </template>

          <template #footer>
            <Button
              size="icon-sm"
              variant="outline"
              class="shrink-0 touch-manipulation"
              :aria-label="$t('access-tokens.action_copy_prefix')"
              :title="$t('access-tokens.action_copy_prefix')"
              @click.stop="copyPrefix(row)"
            >
              <Check
                v-if="copiedField === `prefix:${row.id}`"
                class="text-success"
              />
              <Copy v-else />
            </Button>
            <div class="ml-auto flex shrink-0 items-center" @click.stop>
              <TableRowActions
                :groups="createAccessTokenRowActionGroups(row, rowActions)"
                justify="end"
              />
            </div>
          </template>
        </OperonVxeCard>
      </template>

      <template #name="{ row }">
        <span class="text-foreground text-sm font-medium">{{ row.name }}</span>
      </template>

      <template #tokenPrefix="{ row }">
        <Badge
          as="button"
          type="button"
          variant="secondary"
          class="group/prefix text-muted-foreground hover:text-foreground cursor-pointer gap-1 px-1.5 py-0.5 font-mono text-xs font-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :title="$t('access-tokens.action_copy_prefix')"
          @click.stop="copyPrefix(row)"
        >
          <span>{{ row.tokenPrefix }}...</span>
          <Check
            v-if="copiedField === `prefix:${row.id}`"
            class="text-success size-3"
          />
          <Copy
            v-else
            class="size-3 opacity-0 transition-opacity group-hover/prefix:opacity-70"
          />
        </Badge>
      </template>

      <template #status="{ row }">
        <Badge
          :variant="TOKEN_STATUS_MAP.get(row.status)?.badgeVariant ?? 'outline'"
          class="gap-1 text-xs font-normal"
        >
          <component
            :is="TOKEN_STATUS_MAP.get(row.status)?.icon"
            v-if="TOKEN_STATUS_MAP.get(row.status)?.icon"
            class="size-3"
          />
          <span>
            {{
              TOKEN_STATUS_MAP.get(row.status)?.labelKey
                ? $t(TOKEN_STATUS_MAP.get(row.status)?.labelKey ?? '')
                : row.status
            }}
          </span>
        </Badge>
      </template>

      <template #expiresAt="{ row }">
        <span class="text-muted-foreground text-xs tabular-nums">
          {{
            row.expiresAt
              ? formatDate(row.expiresAt)
              : $t('access-tokens.exp_never')
          }}
        </span>
      </template>

      <template #lastUsedAt="{ row }">
        <span class="text-muted-foreground text-xs tabular-nums">
          {{
            row.lastUsedAt
              ? formatDate(row.lastUsedAt)
              : $t('access-tokens.never_used')
          }}
        </span>
      </template>

      <template #createdAt="{ row }">
        <span class="text-muted-foreground text-xs tabular-nums">
          {{ formatDate(row.createdAt) }}
        </span>
      </template>

      <template #actions="{ row }">
        <div class="flex justify-end" @click.stop>
          <TableRowActions
            :groups="createAccessTokenRowActionGroups(row, rowActions)"
            justify="end"
          />
        </div>
      </template>

      <template #empty>
        <EmptyState
          class="min-h-[200px]"
          :description="
            isFiltered
              ? $t('access-tokens.empty_filter_desc')
              : $t('access-tokens.empty_all_desc')
          "
          :title="
            isFiltered
              ? $t('access-tokens.empty_filter_title')
              : $t('access-tokens.empty_all_title')
          "
        >
          <Button
            v-if="isFiltered"
            variant="outline"
            size="sm"
            @click="clearAllFilters"
          >
            {{ $t('access-tokens.clear_filters') }}
          </Button>
          <Button
            v-else-if="store.error"
            variant="outline"
            size="sm"
            @click="refreshAll"
          >
            {{ $t('common.refresh') }}
          </Button>
          <Button v-else size="sm" @click="createOpen = true">
            <Plus data-icon="inline-start" />
            <span>{{ $t('access-tokens.generate_btn') }}</span>
          </Button>
        </EmptyState>
      </template>

      <template #footer>
        <OperonVxeFooterMetrics
          :items="footerMetrics"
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

    <TokenCreateSheet v-if="createMounted" v-model:open="createOpen" />

    <TokenConfirmDialog
      v-model:open="confirmOpen"
      :action="confirmAction"
      :target="confirmTarget"
      @confirmed="handleConfirmed"
    />
  </Page>
</template>

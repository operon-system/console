<script setup lang="ts">
import type {
  FooterMetricItem,
  OperonVxeGridExpose,
  TableRowActionGroup,
  VxeTableDefines,
} from '@operon/common-ui';
import type { NotificationItem } from '@operon/layouts';

import type { NotificationRowCallbacks } from './columns';

import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import {
  confirm,
  createClientVxeFetcher,
  downloadCsv,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeFooterMetrics,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
  TableRowActions,
  useOperonVxeTable,
} from '@operon/common-ui';
import { openWindow } from '@operon/utils';

import { Badge, Button } from '@operon-core/shadcn-ui';

import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CircleDot,
  ExternalLink,
  ListX,
  Trash2,
  TriangleAlert,
} from '@lucide/vue';

import { $t } from '#/locales';
import { useNotificationStore } from '#/store';

import {
  createNotificationFilterFields,
  createNotificationRowActionGroups,
  createNotificationsGridOptions,
  createNotificationToggleColumns,
  NOTIFICATION_CSV_COLUMNS,
  NOTIFICATION_SEVERITY_META,
  resolveSeverity,
} from './columns';

defineOptions({ name: 'NotificationsView' });

const router = useRouter();
const notificationStore = useNotificationStore();
const gridRef = ref<null | OperonVxeGridExpose<NotificationItem>>(null);

const toggleColumns = computed(() => createNotificationToggleColumns());
const filterFields = computed(() => createNotificationFilterFields());

const stats = computed(() => {
  const list = notificationStore.items;
  let unread = 0;
  let alerts = 0;
  for (const item of list) {
    if (!item.isRead) {
      unread += 1;
    }
    const sev = resolveSeverity(item.severity);
    if (sev === 'warning' || sev === 'error') {
      alerts += 1;
    }
  }
  return {
    alerts,
    total: list.length,
    unread,
  };
});

function navigateToItem(item: NotificationItem) {
  notificationStore.markRead(item.id);
  if (!item.link) return;
  if (item.link.startsWith('http://') || item.link.startsWith('https://')) {
    openWindow(item.link);
    return;
  }
  void router.push({
    path: item.link,
    query: item.query || {},
    state: item.state,
  });
}

const rowActions: NotificationRowCallbacks = {
  onMarkRead: (item) => notificationStore.markRead(item.id),
  onOpen: (item) => navigateToItem(item),
  onRemove: (item) => notificationStore.remove(item.id),
};

const fetchPage = createClientVxeFetcher<NotificationItem>({
  facetExtractors: {
    severity: (item) => resolveSeverity(item.severity),
    status: (item) => (item.isRead ? 'read' : 'unread'),
  },
  getSource: () => notificationStore.items,
  matchesKeyword: (item, q) =>
    item.title.toLowerCase().includes(q) ||
    (item.message || '').toLowerCase().includes(q) ||
    (item.source || '').toLowerCase().includes(q),
  sortExtractors: {
    date: (item) => item.date || '',
    severity: (item) => resolveSeverity(item.severity),
    source: (item) => item.source || '',
    status: (item) => (item.isRead ? '1' : '0'),
    title: (item) => item.title || '',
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
} = useOperonVxeTable<NotificationItem>({
  bulkActions: (): TableRowActionGroup[] => [
    {
      id: 'notif-actions',
      items: [
        {
          disabled: unreadSelectedCount.value === 0,
          icon: CheckCheck,
          id: 'mark-read',
          label: $t('page.notifications.bulkMarkRead'),
          onSelect: () => handleMarkSelectedRead(),
        },
      ],
    },
    {
      id: 'notif-danger',
      items: [
        {
          destructive: true,
          icon: Trash2,
          id: 'delete',
          label: $t('page.notifications.bulkDelete'),
          onSelect: () => handleDeleteSelected(),
        },
      ],
    },
  ],
  columns: toggleColumns,
  createGridOptions: createNotificationsGridOptions,
  defaultPageSize: 20,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createNotificationRowActionGroups(row, rowActions),
  rowKey: 'id',
  storageKey: 'operon:notifications:table:vxe',
});

watch(
  () => notificationStore.items,
  () => {
    void silentRefresh();
  },
  { deep: true },
);

const footerMetricItems = computed<FooterMetricItem[]>(() => [
  {
    icon: Bell,
    iconClass: 'text-muted-foreground',
    key: 'all',
    label: $t('page.notifications.metricTotal'),
    value: stats.value.total,
  },
  {
    columnId: 'status',
    filterValue: 'unread',
    icon: CircleDot,
    iconClass: 'text-primary',
    key: 'unread',
    label: $t('page.notifications.metricUnread'),
    value: stats.value.unread,
  },
  {
    columnId: 'severity',
    filterValue: 'warning',
    icon: TriangleAlert,
    iconClass: 'text-warning',
    key: 'warning',
    label: $t('page.notifications.metricAlerts'),
    value: stats.value.alerts,
  },
  {
    icon: notificationStore.doNotDisturb ? BellOff : Bell,
    iconClass: notificationStore.doNotDisturb
      ? 'text-muted-foreground'
      : 'text-success',
    key: 'mode',
    label: $t('page.notifications.metricMode'),
    onClick: () =>
      notificationStore.setDoNotDisturb(!notificationStore.doNotDisturb),
    value: notificationStore.doNotDisturb
      ? $t('page.notifications.modeMuted')
      : $t('page.notifications.modeActive'),
  },
]);

function handleExportCsv(rows: NotificationItem[]) {
  downloadCsv({
    columns: NOTIFICATION_CSV_COLUMNS,
    filename: `operon-notifications-${new Date().toISOString().slice(0, 10)}.csv`,
    rows,
  });
}

function handleMarkSelectedRead() {
  const ids = selectedRows.value
    .filter((item: NotificationItem) => !item.isRead)
    .map((item: NotificationItem) => item.id);
  notificationStore.markManyRead(ids);
  clearSelection();
}

function handleDeleteSelected() {
  const ids = selectedRows.value.map((item: NotificationItem) => item.id);
  notificationStore.removeMany(ids);
  clearSelection();
}

async function requestClearAll() {
  if (notificationStore.items.length === 0) return;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      notificationStore.clear();
      clearSelection();
      return true;
    },
    cancelText: $t('common.cancel'),
    confirmText: $t('page.notifications.clearAll'),
    content: $t('page.notifications.clearConfirmDesc', {
      count: notificationStore.items.length,
    }),
    icon: 'warning',
    title: $t('page.notifications.clearConfirmTitle'),
  }).catch(() => {});
}

function handleCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<NotificationItem>,
) {
  if (isInteractiveVxeCellTarget(params)) {
    return;
  }
  if (params.row.link) {
    navigateToItem(params.row);
  } else {
    notificationStore.markRead(params.row.id);
  }
}

const unreadSelectedCount = computed<number>(
  () =>
    selectedRows.value.filter((item: NotificationItem) => !item.isRead).length,
);
</script>

<template>
  <Page
    :title="$t('page.notifications.title')"
    :description="$t('page.notifications.description')"
    content-class="flex min-h-0 flex-1 flex-col gap-3.5"
  >
    <template #header-right>
      <Button
        variant="outline"
        size="sm"
        class="h-8 gap-1.5 shadow-none"
        data-testid="toggle-dnd-btn"
        @click="
          notificationStore.setDoNotDisturb(!notificationStore.doNotDisturb)
        "
      >
        <Bell v-if="notificationStore.doNotDisturb" class="size-3.5" />
        <BellOff v-else class="size-3.5" />
        <span>
          {{
            notificationStore.doNotDisturb
              ? $t('page.notifications.enableAlerts')
              : $t('page.notifications.muteAlerts')
          }}
        </span>
      </Button>
      <Button
        variant="outline"
        size="sm"
        class="h-8 gap-1.5 shadow-none"
        :disabled="stats.unread === 0"
        data-testid="mark-all-read-btn"
        @click="notificationStore.markAllRead()"
      >
        <CheckCheck class="size-3.5" />
        <span>{{ $t('page.notifications.markAllRead') }}</span>
      </Button>
      <Button
        variant="outline"
        size="sm"
        class="text-destructive hover:text-destructive h-8 gap-1.5 shadow-none"
        :disabled="stats.total === 0"
        data-testid="clear-all-btn"
        @click="requestClearAll"
      >
        <ListX class="size-3.5" />
        <span>{{ $t('page.notifications.clearAll') }}</span>
      </Button>
    </template>

    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :maximized="maximized"
      :options="gridOptions"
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
          :has-extra-filters="hasExtraFilters"
          :infinite-scroll="infiniteScroll"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-export-csv="() => handleExportCsv(notificationStore.items)"
          :on-refresh="() => void silentRefresh()"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('page.notifications.searchPlaceholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('page.notifications.bulkSelected', {
              count: selectedRows.length,
            })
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

      <template #status="{ row }">
        <Badge
          :variant="row.isRead ? 'outline' : 'info'"
          class="gap-1 text-xs font-normal"
        >
          <Check v-if="row.isRead" class="size-3" />
          <CircleDot v-else class="size-3" />
          <span>
            {{
              row.isRead
                ? $t('page.notifications.statusRead')
                : $t('page.notifications.statusUnread')
            }}
          </span>
        </Badge>
      </template>

      <template #severity="{ row }">
        <Badge
          :variant="
            NOTIFICATION_SEVERITY_META[resolveSeverity(row.severity)]
              .badgeVariant
          "
          class="gap-1 text-xs font-normal"
        >
          <component
            :is="NOTIFICATION_SEVERITY_META[resolveSeverity(row.severity)].icon"
            class="size-3"
          />
          <span>
            {{
              $t(
                NOTIFICATION_SEVERITY_META[resolveSeverity(row.severity)]
                  .labelKey,
              )
            }}
          </span>
        </Badge>
      </template>

      <template #title="{ row }">
        <div class="flex min-w-0 flex-col gap-0.5 py-0.5">
          <div class="flex items-center gap-1.5">
            <Button
              type="button"
              variant="link"
              size="sm"
              class="text-foreground h-auto justify-start truncate p-0 text-left text-sm"
              :class="!row.isRead ? 'font-semibold' : 'font-medium'"
              @click.stop="
                row.link
                  ? navigateToItem(row)
                  : notificationStore.markRead(row.id)
              "
            >
              <span class="truncate">{{ row.title }}</span>
            </Button>
          </div>
          <span
            v-if="row.message"
            class="text-muted-foreground line-clamp-2 text-xs leading-relaxed"
          >
            {{ row.message }}
          </span>
        </div>
      </template>

      <template #source="{ row }">
        <Badge v-if="row.source" variant="outline" class="font-mono text-xs">
          {{ row.source }}
        </Badge>
        <span v-else class="text-muted-foreground text-xs">-</span>
      </template>

      <template #date="{ row }">
        <span
          class="text-muted-foreground text-xs whitespace-nowrap tabular-nums"
        >
          {{ row.date || '-' }}
        </span>
      </template>

      <template #actions="{ row }">
        <div class="flex items-center justify-end gap-1" @click.stop>
          <Button
            v-if="row.link"
            size="sm"
            variant="outline"
            class="h-7 gap-1 px-2 text-xs shadow-none"
            @click="navigateToItem(row)"
          >
            <ExternalLink class="size-3" />
            <span>{{
              row.actionLabel || $t('page.notifications.openLink')
            }}</span>
          </Button>
          <TableRowActions
            :groups="createNotificationRowActionGroups(row, rowActions)"
            justify="end"
          />
        </div>
      </template>

      <template #empty>
        <EmptyState
          class="min-h-[200px]"
          :description="
            isFiltered
              ? $t('common.noMatchingRecords')
              : $t('page.notifications.emptyDesc')
          "
          :icon="Bell"
          icon-class="size-5"
          :title="
            isFiltered
              ? $t('common.noMatchingRecords')
              : $t('page.notifications.emptyTitle')
          "
        />
      </template>

      <template #footer>
        <OperonVxeFooterMetrics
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
          :page-sizes="[10, 20, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>
  </Page>
</template>

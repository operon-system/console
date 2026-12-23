<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';

import type { Task } from '../tasks/data/schema';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import {
  ActionUndoBar,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useGatewayHeartbeat } from '@operon/kernel';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Progress,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check, Copy, Globe, Plus, Star } from '@lucide/vue';

import { useTasksOverviewActions } from '../composables/use-tasks-overview';
import { $t } from '../locales';
import { useTasksStore } from '../stores/tasks';
import {
  createTaskFilterFields,
  createTaskRowActionGroups,
  createTasksGridOptions,
  createTaskToggleColumns,
  TASK_ASSIGNEE_MAP,
  TASK_LABEL_MAP,
  TASK_PRIORITY_MAP,
  TASK_STATUS_MAP,
} from '../tasks/components/columns';
import TaskInspectorSheet from '../tasks/components/task-inspector-sheet.vue';
import {
  buildTaskBulkActionGroups,
  createTasksFetcher,
} from '../tasks/components/task-table-config';
import TasksTableMetrics from '../tasks/components/tasks-table-metrics.vue';
import TasksTableRowActions from '../tasks/components/tasks-table-row-actions.vue';
import {
  getLabelText,
  getPriorityText,
  getStatusText,
} from '../tasks/data/data';

defineOptions({ name: 'TasksOverviewView' });

const store = useTasksStore();
const gateway = useGatewayHeartbeat();

const favoritesOnly = ref(false);
const visibleTasks = computed(() =>
  favoritesOnly.value
    ? store.tasks.filter((task) => task.favorite)
    : store.tasks,
);

const {
  activeTask,
  confirmDeleteTasks,
  copiedId,
  deleteDialogOpen,
  deleting,
  handleBulkDelete,
  handleBulkUpdate,
  handleCreate,
  handleDeleteSingle,
  handleExportCsv,
  handleExportJson,
  handleReset,
  handleSave,
  handleUndoMarkDone,
  inspectorMode,
  inspectorOpen,
  openCreateSheet,
  openInspectSheet,
  pendingDelete,
  rowActions,
  undoDone,
  undoingDone,
} = useTasksOverviewActions();

onMounted(() => {
  store.subscribeEvents();
  void store.syncFromGateway().catch(() => {
    // Error captured cleanly in store.syncError banner
  });
});

onBeforeUnmount(() => {
  store.unsubscribeEvents();
});

watch(
  [() => gateway.isHealthy.value, () => store.activeWorkspaceId],
  ([healthy], [prevHealthy, prevWs]) => {
    if (healthy && (!prevHealthy || store.activeWorkspaceId !== prevWs)) {
      void store.syncFromGateway().catch(() => {});
    }
  },
);

const gridRef = ref<null | OperonVxeGridExpose<Task>>(null);
const filterFields = computed(() => createTaskFilterFields(store.browsers));
const toggleColumns = createTaskToggleColumns();

const fetchPage = createTasksFetcher(() => visibleTasks.value);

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
} = useOperonVxeTable<Task>({
  bulkActions: ({ selectedRows: picked }) =>
    buildTaskBulkActionGroups({
      browsers: store.browsers,
      clearSelection: () => {
        void clearSelection();
      },
      onBulkDelete: handleBulkDelete,
      onBulkUpdate: handleBulkUpdate,
      onExportCsv: handleExportCsv,
      onExportJson: handleExportJson,
      picked,
    }),
  columns: toggleColumns,
  createGridOptions: (ctx) => createTasksGridOptions(ctx),
  defaultColumnVisibility: { label: false },
  defaultPageSize: 10,
  exportFilename: 'operon-tasks',
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) => createTaskRowActionGroups(row, rowActions),
  rowKey: 'id',
  storageKey: 'operon:tasks:table:vxe',
});

watch(favoritesOnly, () => {
  void silentRefresh(true);
});

watch(
  () => store.tasks,
  () => {
    void silentRefresh();
  },
);

function handleClearAllFilters() {
  favoritesOnly.value = false;
  clearAllFilters();
}

function handleCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<Task>,
) {
  if (isInteractiveVxeCellTarget(params)) {
    return;
  }
  openInspectSheet(params.row);
}
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5">
    <template #header-right>
      <Button
        size="sm"
        class="h-8 gap-1.5 text-xs font-medium shadow-2xs"
        @click="openCreateSheet"
      >
        <Plus data-icon="inline-start" />
        <span>{{ $t('tasks.new_task') }}</span>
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
          :has-extra-filters="hasExtraFilters || favoritesOnly"
          :infinite-scroll="infiniteScroll"
          :loading="store.loading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-export-csv="() => handleExportCsv(store.tasks)"
          :on-refresh="handleReset"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('tasks.filter_placeholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="$t('tasks.bulk_selected')"
          @clear-all-filters="handleClearAllFilters"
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
            <Button
              variant="outline"
              size="sm"
              :class="
                cn(
                  'h-8 border-dashed text-xs font-normal transition-colors',
                  favoritesOnly
                    ? 'border-warning/40 bg-warning/10 font-medium text-warning'
                    : 'border-border/80 text-muted-foreground hover:text-foreground',
                )
              "
              @click="favoritesOnly = !favoritesOnly"
            >
              <Star
                data-icon="inline-start"
                :class="
                  cn(favoritesOnly ? 'fill-warning text-warning' : 'opacity-70')
                "
              />
              {{ $t('tasks.pinned') }}
            </Button>
          </template>
        </OperonVxeToolbar>
      </template>

      <template #id="{ row }">
        <div class="flex items-center gap-1 whitespace-nowrap" @click.stop>
          <button
            type="button"
            :title="
              row.favorite
                ? $t('tasks.unpin_favorite')
                : $t('tasks.pin_favorite')
            "
            :class="
              cn(
                'hover:bg-muted rounded-sm p-0.5 transition-opacity',
                row.favorite
                  ? 'opacity-100'
                  : 'opacity-20 group-hover/row:opacity-80',
              )
            "
            @click="rowActions.onToggleFavorite(row.id)"
          >
            <Star
              :class="
                cn(
                  'size-3.5 transition-colors',
                  row.favorite
                    ? 'fill-warning text-warning'
                    : 'text-muted-foreground',
                )
              "
            />
          </button>
          <button
            type="button"
            :title="$t('tasks.copy_task_id')"
            class="group/id text-muted-foreground hover:bg-muted hover:text-foreground inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-xs tabular-nums transition-colors"
            @click="rowActions.onCopyId(row.id)"
          >
            <span>{{ row.id }}</span>
            <Check v-if="copiedId === row.id" class="text-success size-3" />
            <Copy
              v-else
              class="size-3 opacity-0 transition-opacity group-hover/id:opacity-70"
            />
          </button>
        </div>
      </template>

      <template #title="{ row }">
        <div class="flex items-center gap-2">
          <Badge
            v-if="TASK_LABEL_MAP.get(row.label)"
            variant="outline"
            :class="
              cn(
                'shrink-0 rounded-sm px-1.5 py-0.5 text-ui-caption font-medium',
                TASK_LABEL_MAP.get(row.label)?.badgeClass,
              )
            "
          >
            {{
              getLabelText(
                row.label,
                TASK_LABEL_MAP.get(row.label)?.label ?? row.label,
              )
            }}
          </Badge>
          <Button
            type="button"
            variant="link"
            size="sm"
            class="text-foreground hover:text-primary h-auto max-w-[460px] justify-start truncate p-0 text-left text-ui-label font-medium 2xl:max-w-[680px]"
            @click.stop="openInspectSheet(row)"
          >
            <span class="truncate">{{ row.title }}</span>
          </Button>
        </div>
      </template>

      <template #label="{ row }">
        <Badge
          v-if="TASK_LABEL_MAP.get(row.label)"
          variant="outline"
          :class="
            cn('rounded-sm text-xs', TASK_LABEL_MAP.get(row.label)?.badgeClass)
          "
        >
          {{
            getLabelText(
              row.label,
              TASK_LABEL_MAP.get(row.label)?.label ?? row.label,
            )
          }}
        </Badge>
      </template>

      <template #status="{ row }">
        <div
          v-if="TASK_STATUS_MAP.get(row.status)"
          :class="
            cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
              TASK_STATUS_MAP.get(row.status)?.pillClass,
            )
          "
        >
          <component
            :is="TASK_STATUS_MAP.get(row.status)?.icon"
            class="size-3 shrink-0"
          />
          <span>
            {{
              getStatusText(
                row.status,
                TASK_STATUS_MAP.get(row.status)?.label ?? row.status,
              )
            }}
          </span>
        </div>
      </template>

      <template #priority="{ row }">
        <div
          v-if="TASK_PRIORITY_MAP.get(row.priority)"
          :class="
            cn(
              'inline-flex items-center gap-1.5 text-xs whitespace-nowrap',
              TASK_PRIORITY_MAP.get(row.priority)?.textClass,
            )
          "
        >
          <component
            :is="TASK_PRIORITY_MAP.get(row.priority)?.icon"
            class="size-3.5 shrink-0"
          />
          <span>
            {{
              getPriorityText(
                row.priority,
                TASK_PRIORITY_MAP.get(row.priority)?.label ?? row.priority,
              )
            }}
          </span>
        </div>
      </template>

      <template #assignee="{ row }">
        <div
          v-if="TASK_ASSIGNEE_MAP.get(row.assignee)"
          :title="`${TASK_ASSIGNEE_MAP.get(row.assignee)?.label} — ${TASK_ASSIGNEE_MAP.get(row.assignee)?.role}`"
          class="inline-flex items-center gap-2"
        >
          <Avatar class="size-5 text-2xs">
            <AvatarFallback
              :class="
                cn(
                  'font-semibold',
                  TASK_ASSIGNEE_MAP.get(row.assignee)?.avatarClass,
                )
              "
            >
              {{ TASK_ASSIGNEE_MAP.get(row.assignee)?.initials }}
            </AvatarFallback>
          </Avatar>
          <span class="text-foreground/85 truncate text-xs whitespace-nowrap">
            {{ TASK_ASSIGNEE_MAP.get(row.assignee)?.label }}
          </span>
        </div>
      </template>

      <template #browserId="{ row }">
        <Badge
          v-if="row.browserName || row.browserId"
          variant="outline"
          class="max-w-[152px] gap-1.5 rounded-sm px-2 py-0.5 text-xs font-normal"
        >
          <Globe class="text-primary size-3 shrink-0" />
          <span class="truncate">{{ row.browserName || row.browserId }}</span>
        </Badge>
        <span v-else class="text-muted-foreground/60 text-xs italic">
          {{ $t('tasks.unassigned') }}
        </span>
      </template>

      <template #progress="{ row }">
        <div class="flex items-center gap-2">
          <Progress :model-value="row.progress" class="h-1.5 w-14" />
          <span class="text-muted-foreground w-8 text-right font-mono text-xs">
            {{ row.progress }}%
          </span>
        </div>
      </template>

      <template #updatedAt="{ row }">
        <span class="text-muted-foreground text-xs whitespace-nowrap">
          {{ row.updatedAt }}
        </span>
      </template>

      <template #actions="{ row }">
        <div class="flex justify-end" @click.stop>
          <TasksTableRowActions :actions="rowActions" :task="row" />
        </div>
      </template>

      <template #empty>
        <EmptyState
          class="min-h-[200px]"
          :description="
            isFiltered || favoritesOnly
              ? $t('tasks.empty_description')
              : $t('tasks.empty_all_description')
          "
          :title="
            isFiltered || favoritesOnly
              ? $t('tasks.empty_title')
              : $t('tasks.empty_all_title')
          "
        />
      </template>

      <template #footer>
        <TasksTableMetrics
          :loaded="loadedCount"
          :loading="loadingMore"
          :metrics="store.metrics"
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
          :page-sizes="[10, 20, 30, 40, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>

    <ActionUndoBar
      :dismiss-label="$t('common.close')"
      :label="$t('tasks.undo_marked_done', { count: undoDone?.count ?? 0 })"
      :loading="undoingDone"
      :open="Boolean(undoDone)"
      :reset-key="undoDone?.key ?? 0"
      :undo-label="$t('tasks.undo_btn')"
      @dismiss="undoDone = null"
      @undo="handleUndoMarkDone"
    />

    <!-- Slide-Over Inspector / Creator -->
    <TaskInspectorSheet
      v-model:open="inspectorOpen"
      :browsers="store.browsers"
      :mode="inspectorMode"
      :task="activeTask"
      @create="handleCreate"
      @save="handleSave"
      @delete="handleDeleteSingle"
    />

    <AlertDialog
      :open="deleteDialogOpen"
      @update:open="
        (open: boolean) => {
          if (!deleting) deleteDialogOpen = open;
        }
      "
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t('tasks.delete_confirm_title') }}
          </AlertDialogTitle>
          <AlertDialogDescription v-if="pendingDelete">
            {{
              pendingDelete.ids.length === 1
                ? $t('tasks.delete_confirm_single', {
                    id: pendingDelete.ids[0] ?? '',
                  })
                : $t('tasks.delete_confirm_bulk', {
                    count: pendingDelete.ids.length,
                  })
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleting">
            {{ $t('tasks.cancel_btn') }}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            :disabled="deleting"
            @click.prevent="confirmDeleteTasks"
          >
            {{ $t('tasks.delete_btn') }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Page>
</template>

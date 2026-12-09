<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';

import type { Task, TaskDraft } from '../tasks/data/schema';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import {
  ActionUndoBar,
  createClientVxeFetcher,
  downloadCsv,
  downloadJson,
  EmptyState,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
  useAsyncAction,
  useClipboard,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useDaemonHeartbeat, useKernel } from '@operon/kernel';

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

import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  Flame,
  Globe,
  Plus,
  Star,
  Trash2,
  UserCheck,
} from '@lucide/vue';

import { $t } from '../locales';
import { TASK_CSV_COLUMNS, useTasksStore } from '../stores/tasks';
import {
  createTaskFilterFields,
  createTaskRowActionGroups,
  createTasksGridOptions,
  createTaskToggleColumns,
  TASK_ASSIGNEE_MAP,
  TASK_LABEL_MAP,
  TASK_PRIORITY_MAP,
  TASK_PRIORITY_RANK,
  TASK_STATUS_MAP,
} from '../tasks/components/columns';
import TaskInspectorSheet from '../tasks/components/task-inspector-sheet.vue';
import TasksTableMetrics from '../tasks/components/tasks-table-metrics.vue';
import TasksTableRowActions from '../tasks/components/tasks-table-row-actions.vue';
import {
  assignees,
  getLabelText,
  getPriorityText,
  getStatusText,
  priorities,
  statuses,
} from '../tasks/data/data';

defineOptions({ name: 'TasksOverviewView' });

const store = useTasksStore();
const kernel = useKernel();
const daemon = useDaemonHeartbeat();
const { execute } = useAsyncAction();
const { copiedField: copiedId, copyToClipboard } = useClipboard();

const favoritesOnly = ref(false);
const visibleTasks = computed(() =>
  favoritesOnly.value
    ? store.tasks.filter((task) => task.favorite)
    : store.tasks,
);

const inspectorOpen = ref(false);
const inspectorMode = ref<'create' | 'edit'>('edit');
const activeTaskId = ref<null | string>(null);
const activeTask = computed<null | Task>(() =>
  activeTaskId.value
    ? (store.tasks.find((t) => t.id === activeTaskId.value) ?? null)
    : null,
);

function openCreateSheet() {
  inspectorMode.value = 'create';
  activeTaskId.value = null;
  inspectorOpen.value = true;
}

function openInspectSheet(task: Task) {
  inspectorMode.value = 'edit';
  activeTaskId.value = task.id;
  inspectorOpen.value = true;
}

async function copyTaskId(id: string) {
  await copyToClipboard(id, id);
}

function handleExportCsv(rows: Task[]) {
  downloadCsv({
    columns: TASK_CSV_COLUMNS,
    filename: 'operon-tasks.csv',
    rows,
  });
  void kernel.notifications?.push?.({
    channels: ['in-app'],
    link: '/tasks',
    severity: 'success',
    title: $t('tasks.toast_exported_csv', { count: rows.length }),
  });
}

function handleExportJson(rows: Task[]) {
  downloadJson('operon-tasks.json', rows);
  void kernel.notifications?.push?.({
    channels: ['in-app'],
    link: '/tasks',
    severity: 'success',
    title: $t('tasks.toast_exported_json', { count: rows.length }),
  });
}

onMounted(() => {
  store.subscribeEvents();
  void store.syncFromDaemon().catch(() => {
    // Error captured cleanly in store.syncError banner
  });
});

onBeforeUnmount(() => {
  store.unsubscribeEvents();
});

watch(
  [() => daemon.isHealthy.value, () => store.activeWorkspaceId],
  ([healthy], [prevHealthy, prevWs]) => {
    if (healthy && (!prevHealthy || store.activeWorkspaceId !== prevWs)) {
      void store.syncFromDaemon().catch(() => {});
    }
  },
);

const pendingDelete = ref<null | {
  clearSelection?: () => void;
  ids: string[];
}>(null);
const deleteDialogOpen = ref(false);
const deleting = ref(false);

async function runWithTaskToast<T>(
  action: () => Promise<T>,
  onSuccess: (res: T) => null | { message: string },
  fallbackErrorKey: string,
): Promise<boolean> {
  const result = await execute(action, {
    errorFallback: $t(fallbackErrorKey),
    success: (res) => onSuccess(res)?.message ?? '',
    tracking: { action: fallbackErrorKey, view: 'TasksOverview' },
  });
  return result.ok;
}

async function handleCreate(draft: TaskDraft) {
  await runWithTaskToast(
    () => store.createTaskPersisted(draft),
    (created) => ({
      message: $t('tasks.toast_created', {
        id: created.id,
        title: created.title,
      }),
    }),
    'tasks.toast_create_failed',
  );
}

async function handleSave(id: string, draft: TaskDraft) {
  await runWithTaskToast(
    () => store.updateTaskPersisted(id, draft),
    () => ({ message: $t('tasks.toast_saved', { id }) }),
    'tasks.toast_update_failed',
  );
}

function handleDeleteSingle(id: string) {
  pendingDelete.value = { ids: [id] };
  deleteDialogOpen.value = true;
}

interface TaskUndoSnapshot {
  id: string;
  progress: number;
  status: Task['status'];
}

const undoDone = ref<null | {
  count: number;
  key: number;
  snapshots: TaskUndoSnapshot[];
}>(null);
const undoingDone = ref(false);
let undoDoneSeq = 0;

async function markTasksDone(targets: Task[], afterCommit?: () => void) {
  const pending = targets.filter((t) => t.status !== 'done');
  if (pending.length === 0) return;

  const snapshots: TaskUndoSnapshot[] = pending.map((t) => ({
    id: t.id,
    progress: t.progress,
    status: t.status,
  }));

  const result = await execute(
    () =>
      store.bulkUpdatePersisted(
        snapshots.map((s) => s.id),
        { status: 'done' },
      ),
    {
      errorFallback:
        pending.length === 1
          ? $t('tasks.toast_update_failed')
          : $t('tasks.toast_updates_failed'),
      tracking: { action: 'tasks.mark_done', view: 'TasksOverview' },
    },
  );
  if (!result.ok) return;

  afterCommit?.();
  undoDoneSeq += 1;
  undoDone.value = {
    count: snapshots.length,
    key: undoDoneSeq,
    snapshots,
  };
}

async function handleUndoMarkDone() {
  const batch = undoDone.value;
  if (!batch || undoingDone.value) return;
  undoingDone.value = true;
  try {
    const result = await execute(
      () =>
        Promise.all(
          batch.snapshots.map((snap) =>
            store.updateTaskPersisted(snap.id, {
              progress: snap.progress,
              status: snap.status,
            }),
          ),
        ),
      {
        errorFallback: $t('tasks.toast_undo_failed'),
        tracking: { action: 'tasks.undo_done', view: 'TasksOverview' },
      },
    );
    if (result.ok) {
      undoDone.value = null;
    }
  } finally {
    undoingDone.value = false;
  }
}

async function handleBulkUpdate(
  rows: Task[],
  patch: Partial<
    Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
  >,
  afterDone?: () => void,
) {
  if (patch.status === 'done') {
    await markTasksDone(rows, afterDone);
    return;
  }
  const ids = rows.map((t) => t.id);
  if (ids.length === 0) return;
  await runWithTaskToast(
    () => store.bulkUpdatePersisted(ids, patch),
    (updated) => ({
      message: $t('tasks.toast_bulk_updated', { count: updated }),
    }),
    'tasks.toast_updates_failed',
  );
}

function handleBulkDelete(rows: Task[], clear: () => void) {
  const ids = rows.map((t) => t.id);
  if (ids.length === 0) return;
  pendingDelete.value = { clearSelection: clear, ids };
  deleteDialogOpen.value = true;
}

async function confirmDeleteTasks() {
  const target = pendingDelete.value;
  if (!target || target.ids.length === 0) return;
  deleting.value = true;
  try {
    const isSingle = target.ids.length === 1;
    await runWithTaskToast(
      () => store.deleteTasksPersisted(target.ids),
      (deleted) => {
        target.clearSelection?.();
        return {
          message: isSingle
            ? $t('tasks.toast_deleted', { id: target.ids[0] ?? '' })
            : $t('tasks.toast_bulk_deleted', { count: deleted }),
        };
      },
      isSingle ? 'tasks.toast_delete_failed' : 'tasks.toast_deletes_failed',
    );
  } finally {
    deleting.value = false;
    deleteDialogOpen.value = false;
    pendingDelete.value = null;
  }
}

async function handleReset() {
  await runWithTaskToast(
    () => store.syncFromDaemon(),
    () => ({ message: $t('tasks.toast_reset_synced') }),
    'common.error',
  );
}

const rowActions = {
  onCopyId: copyTaskId,
  onDelete: handleDeleteSingle,
  onDuplicate: async (id: string) => {
    await runWithTaskToast(
      () => store.duplicateTaskPersisted(id),
      (copy) =>
        copy
          ? { message: $t('tasks.toast_duplicated', { id: copy.id }) }
          : null,
      'tasks.toast_duplicate_failed',
    );
  },
  onInspect: openInspectSheet,
  onQuickUpdate: async (
    id: string,
    patch: Partial<
      Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
    >,
  ) => {
    if (patch.status === 'done') {
      const target = store.tasks.find((t) => t.id === id);
      if (target) {
        await markTasksDone([target]);
      }
      return;
    }
    await runWithTaskToast(
      () => store.bulkUpdatePersisted([id], patch),
      () => ({ message: $t('tasks.toast_quick_updated', { id }) }),
      'tasks.toast_update_failed',
    );
  },
  onToggleFavorite: async (id: string) => {
    await runWithTaskToast(
      () => store.toggleFavoritePersisted(id),
      (pinned) => ({
        message: pinned
          ? $t('tasks.toast_pinned', { id })
          : $t('tasks.toast_unpinned', { id }),
      }),
      'tasks.toast_favorite_failed',
    );
  },
};

const gridRef = ref<null | OperonVxeGridExpose<Task>>(null);
const filterFields = computed(() => createTaskFilterFields(store.browsers));
const toggleColumns = createTaskToggleColumns();

const fetchPage = createClientVxeFetcher<Task>({
  facetExtractors: {
    assignee: (t) => t.assignee,
    browserId: (t) => t.browserId ?? '__unassigned__',
    label: (t) => t.label,
    priority: (t) => t.priority,
    status: (t) => t.status,
  },
  getSource: () => visibleTasks.value,
  matchesKeyword: (t, q) => {
    const owner = TASK_ASSIGNEE_MAP.get(t.assignee)?.label ?? '';
    return (
      t.title.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q) ||
      t.label.toLowerCase().includes(q) ||
      owner.toLowerCase().includes(q)
    );
  },
  sortExtractors: {
    browserId: (t) => t.browserName || t.browserId || '',
    priority: (t) => TASK_PRIORITY_RANK.get(t.priority) ?? 0,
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
} = useOperonVxeTable<Task>({
  bulkActions: ({ selectedRows: picked }) => {
    const hasUnfinished = picked.some((t) => t.status !== 'done');
    return [
      {
        id: 'task-status',
        items: [
          ...(hasUnfinished
            ? [
                {
                  icon: Check,
                  iconClass: 'text-success',
                  id: 'mark-done',
                  label: $t('tasks.action_mark_done'),
                  onSelect: () =>
                    void handleBulkUpdate(picked, { status: 'done' }, clearSelection),
                },
              ]
            : []),
          {
            children: statuses.map((s) => ({
              icon: s.icon,
              id: `status-${s.value}`,
              label: getStatusText(s.value, s.label),
              onSelect: () =>
                void handleBulkUpdate(picked, { status: s.value }, clearSelection),
            })),
            icon: CheckCircle2,
            iconClass: 'text-primary',
            id: 'set-status',
            label: $t('tasks.col_status'),
          },
          {
            children: priorities.map((p) => ({
              icon: p.icon,
              id: `priority-${p.value}`,
              label: getPriorityText(p.value, p.label),
              onSelect: () =>
                void handleBulkUpdate(picked, { priority: p.value }, clearSelection),
            })),
            icon: Flame,
            iconClass: 'text-warning',
            id: 'set-priority',
            label: $t('tasks.col_priority'),
          },
          {
            children: assignees.map((a) => ({
              id: `assignee-${a.value}`,
              label: a.label,
              onSelect: () =>
                void handleBulkUpdate(picked, { assignee: a.value }, clearSelection),
            })),
            icon: UserCheck,
            iconClass: 'text-success',
            id: 'assign-owner',
            label: $t('tasks.bulk_assign'),
          },
          ...(store.browsers.length > 0
            ? [
                {
                  children: [
                    {
                      id: 'browser-none',
                      label: $t('tasks.unassigned'),
                      onSelect: () =>
                        void handleBulkUpdate(
                          picked,
                          { browserId: null },
                          clearSelection,
                        ),
                    },
                    ...store.browsers.map((b) => ({
                      icon: Globe,
                      id: `browser-${b.id}`,
                      label: b.name,
                      onSelect: () =>
                        void handleBulkUpdate(
                          picked,
                          { browserId: b.id },
                          clearSelection,
                        ),
                    })),
                  ],
                  icon: Globe,
                  iconClass: 'text-primary',
                  id: 'assign-browser',
                  label: $t('tasks.col_browser'),
                },
              ]
            : []),
        ],
      },
      {
        id: 'task-export',
        items: [
          {
            icon: Download,
            id: 'export-csv',
            label: 'CSV',
            onSelect: () => handleExportCsv(picked),
          },
          {
            icon: FileJson,
            id: 'export-json',
            label: 'JSON',
            onSelect: () => handleExportJson(picked),
          },
        ],
      },
      {
        id: 'task-danger',
        items: [
          {
            destructive: true,
            icon: Trash2,
            id: 'delete',
            label: $t('common.delete'),
            onSelect: () => handleBulkDelete(picked, clearSelection),
          },
        ],
      },
    ];
  },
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

function handleCellClick(params: VxeTableDefines.CellClickEventParams<Task>) {
  if (
    params.column?.type === 'checkbox' ||
    params.column?.field === 'actions'
  ) {
    return;
  }
  const target = params.$event?.target as HTMLElement | null | undefined;
  if (target?.closest('button, a, [role="button"], .vxe-cell--checkbox')) {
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
      @cell-click="handleCellClick"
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
          <span
            class="text-foreground group-hover/row:text-primary max-w-[460px] truncate text-ui-label font-medium transition-colors 2xl:max-w-[680px]"
          >
            {{ row.title }}
          </span>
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

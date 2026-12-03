<script lang="ts" setup>
import type { Task, TaskDraft } from '../tasks/data/schema';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { DataTable, downloadCsv, downloadJson } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@operon-core/shadcn-ui';

import {
  Download,
  ListTodo,
  Plus,
} from '@lucide/vue';

import { $t } from '../locales';
import { TASK_CSV_COLUMNS, useTasksStore } from '../stores/tasks';
import { createTaskColumns } from '../tasks/components/columns';
import TaskInspectorSheet from '../tasks/components/task-inspector-sheet.vue';
import TasksTableBulkBar from '../tasks/components/tasks-table-bulk-bar.vue';
import TasksTableMetrics from '../tasks/components/tasks-table-metrics.vue';
import TasksTableToolbar from '../tasks/components/tasks-table-toolbar.vue';

defineOptions({ name: 'TasksOverviewView' });

const kernel = useKernel();
const store = useTasksStore();

const copiedId = ref<null | string>(null);
let copyTimer: ReturnType<typeof setTimeout> | undefined;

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
  try {
    await navigator.clipboard.writeText(id);
  } catch {
    // Clipboard unavailable in restricted contexts
  }
  copiedId.value = id;
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copiedId.value = null;
  }, 1500);
  kernel.events.notify('info', $t('tasks.toast_copied_id', { id }));
}

function handleExportCsv(rows: Task[]) {
  downloadCsv({
    columns: TASK_CSV_COLUMNS,
    filename: 'operon-tasks.csv',
    rows,
  });
  kernel.events.notify(
    'success',
    $t('tasks.toast_exported_csv', { count: rows.length }),
  );
}

function handleExportJson(rows: Task[]) {
  downloadJson('operon-tasks.json', rows);
  kernel.events.notify(
    'success',
    $t('tasks.toast_exported_json', { count: rows.length }),
  );
}

onMounted(() => {
  store.subscribeEvents();
  void store.syncFromDaemon().catch(() => {
    // Error captured cleanly in store.syncError banner
  });
});

onBeforeUnmount(() => {
  clearTimeout(copyTimer);
  store.unsubscribeEvents();
});

watch(
  () => store.activeWorkspaceId,
  () => {
    if (store.isDaemonBacked) {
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
  onSuccess: (res: T) => null | { message: string; type?: 'info' | 'success' },
  fallbackErrorKey: string,
): Promise<boolean> {
  try {
    const res = await action();
    const toastMeta = onSuccess(res);
    if (toastMeta) {
      kernel.events.notify(toastMeta.type ?? 'success', toastMeta.message);
    }
    return true;
  } catch (error: any) {
    kernel.events.notify('error', error?.message || $t(fallbackErrorKey));
    return false;
  }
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

async function handleBulkUpdate(
  selectedRows: Task[],
  patch: Partial<
    Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
  >,
) {
  const ids = selectedRows.map((t) => t.id);
  if (ids.length === 0) return;
  await runWithTaskToast(
    () => store.bulkUpdatePersisted(ids, patch),
    (updated) => ({
      message: $t('tasks.toast_bulk_updated', { count: updated }),
    }),
    'tasks.toast_updates_failed',
  );
}

function handleBulkDelete(selectedRows: Task[], clearSelection: () => void) {
  const ids = selectedRows.map((t) => t.id);
  if (ids.length === 0) return;
  pendingDelete.value = { clearSelection, ids };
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
          type: 'info',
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
  try {
    await store.syncFromDaemon();
    kernel.events.notify('info', $t('tasks.toast_reset_synced'));
  } catch {
    // Surfaced via centralized HttpErrorAlert
  }
}

const columns = createTaskColumns(
  {
    onInspect: openInspectSheet,
    onCopyId: copyTaskId,
    onDuplicate: async (id) => {
      await runWithTaskToast(
        () => store.duplicateTaskPersisted(id),
        (copy) =>
          copy
            ? { message: $t('tasks.toast_duplicated', { id: copy.id }) }
            : null,
        'tasks.toast_duplicate_failed',
      );
    },
    onToggleFavorite: async (id) => {
      await runWithTaskToast(
        () => store.toggleFavoritePersisted(id),
        (pinned) => ({
          message: pinned
            ? $t('tasks.toast_pinned', { id })
            : $t('tasks.toast_unpinned', { id }),
          type: 'info',
        }),
        'tasks.toast_favorite_failed',
      );
    },
    onQuickUpdate: async (id, patch) => {
      await runWithTaskToast(
        () => store.bulkUpdatePersisted([id], patch),
        () => ({ message: $t('tasks.toast_quick_updated', { id }) }),
        'tasks.toast_update_failed',
      );
    },
    onDelete: handleDeleteSingle,
  },
  copiedId,
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-3.5 overflow-hidden p-4 sm:p-5">
    <!-- Compact Single-Line Page Header -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2">
        <ListTodo class="text-primary size-4 shrink-0" />
        <h2 class="text-base font-semibold tracking-tight">
          {{ $t('tasks.title') }}
        </h2>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <Button
          size="sm"
          class="h-8 gap-1.5 text-xs font-medium shadow-2xs"
          @click="openCreateSheet"
        >
          <Plus data-icon="inline-start" />
          <span>{{ $t('tasks.new_task') }}</span>
        </Button>
      </div>
    </div>

    <!-- Reusable Generic DataTable Composed with Domain Slots -->
    <DataTable
      class="min-h-0 flex-1"
      storage-key="operon:tasks:table"
      :columns="columns"
      :data="visibleTasks"
      row-key="id"
      enable-row-selection
      interactive-rows
      :initial-column-visibility="{ label: false }"
      :empty-title="$t('tasks.empty_title')"
      :empty-description="$t('tasks.empty_description')"
      @row-click="openInspectSheet"
      @reset-filters="favoritesOnly = false"
    >
      <template #header="{ table }">
        <TasksTableMetrics :table="table" :metrics="store.metrics" />
      </template>

      <template
        #toolbar="{ table, density, setDensity, isFiltered, resetFilters }"
      >
        <TasksTableToolbar
          :browsers="store.browsers"
          :table="table"
          :density="density"
          :is-filtered="isFiltered"
          :refreshing="store.loading"
          :on-refresh="handleReset"
          :on-export-csv="() => handleExportCsv(store.tasks)"
          v-model:favorites-only="favoritesOnly"
          @update:density="setDensity"
          @reset="resetFilters"
        />
      </template>

      <template #empty="{ isFiltered, resetFilters }">
        <Empty class="min-h-[200px]">
          <EmptyHeader>
            <EmptyTitle>
              {{
                isFiltered
                  ? $t('tasks.empty_title')
                  : $t('tasks.empty_all_title')
              }}
            </EmptyTitle>
            <EmptyDescription>
              {{
                isFiltered
                  ? $t('tasks.empty_description')
                  : $t('tasks.empty_all_description')
              }}
            </EmptyDescription>
          </EmptyHeader>
          <Button
            v-if="isFiltered"
            variant="outline"
            size="sm"
            class="mt-3"
            @click="resetFilters"
          >
            {{ $t('common.table.clearAllFilters') }}
          </Button>
          <Button
            v-else
            variant="outline"
            size="sm"
            class="mt-3"
            @click="openCreateSheet"
          >
            <Plus data-icon="inline-start" />
            <span>{{ $t('tasks.new_task') }}</span>
          </Button>
        </Empty>
      </template>

      <template #footer="{ selectedRows, clearSelection }">
        <TasksTableBulkBar
          :browsers="store.browsers"
          :selected-tasks="selectedRows"
          @bulk-update="(patch) => handleBulkUpdate(selectedRows, patch)"
          @bulk-delete="handleBulkDelete(selectedRows, clearSelection)"
          @export-csv="handleExportCsv(selectedRows)"
          @export-json="handleExportJson(selectedRows)"
          @clear="clearSelection"
        />
      </template>
    </DataTable>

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
  </div>
</template>

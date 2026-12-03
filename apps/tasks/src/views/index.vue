<script lang="ts" setup>
import type { Task, TaskDraft } from '../tasks/data/schema';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { DataTable, downloadCsv, downloadJson } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@operon-core/shadcn-ui';

import {
  AlertCircle,
  Download,
  ListTodo,
  Plus,
  RefreshCw,
  SearchX,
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

async function handleCreate(draft: TaskDraft) {
  try {
    const created = await store.createTaskPersisted(draft);
    kernel.events.notify(
      'success',
      $t('tasks.toast_created', { id: created.id, title: created.title }),
    );
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('tasks.toast_create_failed'),
    );
  }
}

async function handleSave(id: string, draft: TaskDraft) {
  try {
    await store.updateTaskPersisted(id, draft);
    kernel.events.notify('success', $t('tasks.toast_saved', { id }));
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('tasks.toast_update_failed'),
    );
  }
}

async function handleDeleteSingle(id: string) {
  try {
    await store.deleteTasksPersisted([id]);
    kernel.events.notify('info', $t('tasks.toast_deleted', { id }));
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('tasks.toast_delete_failed'),
    );
  }
}

async function handleBulkUpdate(
  selectedRows: Task[],
  patch: Partial<
    Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
  >,
) {
  const ids = selectedRows.map((t) => t.id);
  if (ids.length === 0) return;
  try {
    const updated = await store.bulkUpdatePersisted(ids, patch);
    kernel.events.notify(
      'success',
      $t('tasks.toast_bulk_updated', { count: updated }),
    );
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('tasks.toast_updates_failed'),
    );
  }
}

async function handleBulkDelete(
  selectedRows: Task[],
  clearSelection: () => void,
) {
  const ids = selectedRows.map((t) => t.id);
  if (ids.length === 0) return;
  try {
    const deleted = await store.deleteTasksPersisted(ids);
    clearSelection();
    kernel.events.notify(
      'info',
      $t('tasks.toast_bulk_deleted', { count: deleted }),
    );
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('tasks.toast_deletes_failed'),
    );
  }
}

async function handleReset() {
  try {
    await store.syncFromDaemon();
    kernel.events.notify('info', $t('tasks.toast_reset_synced'));
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('tasks.toast_sync_failed'),
    );
  }
}

const columns = createTaskColumns(
  {
    onInspect: openInspectSheet,
    onCopyId: copyTaskId,
    onDuplicate: async (id) => {
      try {
        const copy = await store.duplicateTaskPersisted(id);
        if (copy)
          kernel.events.notify(
            'success',
            $t('tasks.toast_duplicated', { id: copy.id }),
          );
      } catch (error: any) {
        kernel.events.notify(
          'error',
          error?.message || $t('tasks.toast_duplicate_failed'),
        );
      }
    },
    onToggleFavorite: async (id) => {
      try {
        const pinned = await store.toggleFavoritePersisted(id);
        kernel.events.notify(
          'info',
          pinned
            ? $t('tasks.toast_pinned', { id })
            : $t('tasks.toast_unpinned', { id }),
        );
      } catch (error: any) {
        kernel.events.notify(
          'error',
          error?.message || $t('tasks.toast_favorite_failed'),
        );
      }
    },
    onQuickUpdate: async (id, patch) => {
      try {
        await store.bulkUpdatePersisted([id], patch);
        kernel.events.notify(
          'success',
          $t('tasks.toast_quick_updated', { id }),
        );
      } catch (error: any) {
        kernel.events.notify(
          'error',
          error?.message || $t('tasks.toast_update_failed'),
        );
      }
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
          variant="outline"
          class="text-muted-foreground hover:text-foreground h-8 gap-1.5 text-xs font-normal"
          :disabled="store.loading"
          @click="handleReset"
        >
          <RefreshCw
            class="size-3.5 opacity-70"
            :class="{ 'animate-spin': store.loading }"
          />
          <span class="hidden sm:inline">{{ $t('common.refresh') }}</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          class="text-muted-foreground hover:text-foreground h-8 gap-1.5 text-xs font-normal"
          @click="handleExportCsv(store.tasks)"
        >
          <Download class="size-3.5 opacity-70" />
          <span class="hidden sm:inline">{{ $t('tasks.export_csv') }}</span>
        </Button>
        <Button
          size="sm"
          class="h-8 gap-1.5 text-xs font-medium shadow-2xs"
          @click="openCreateSheet"
        >
          <Plus class="size-3.5" />
          <span>{{ $t('tasks.new_task') }}</span>
        </Button>
      </div>
    </div>

    <!-- Reusable Generic DataTable Composed with Domain Slots -->
    <Alert v-if="store.syncError" variant="destructive">
      <AlertCircle />
      <AlertTitle>{{ $t('tasks.toast_sync_failed') }}</AlertTitle>
      <AlertDescription class="flex items-center justify-between gap-2">
        <span>{{ store.syncError }}</span>
        <Button size="sm" variant="outline" @click="handleReset">
          {{ $t('common.refresh') }}
        </Button>
      </AlertDescription>
    </Alert>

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
          v-model:favorites-only="favoritesOnly"
          @update:density="setDensity"
          @reset="resetFilters"
        />
      </template>

      <template #empty="{ resetFilters }">
        <Empty class="min-h-[240px]">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX class="text-muted-foreground size-5" />
            </EmptyMedia>
            <EmptyTitle>{{ $t('tasks.empty_title') }}</EmptyTitle>
            <EmptyDescription>
              {{ $t('tasks.empty_description') }}
            </EmptyDescription>
          </EmptyHeader>
          <Button
            variant="outline"
            size="sm"
            class="mt-4"
            @click="resetFilters"
          >
            {{ $t('common.table.clearAllFilters') }}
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
  </div>
</template>

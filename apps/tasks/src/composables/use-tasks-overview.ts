import type { Task, TaskDraft } from '../tasks/data/schema';

import { computed, ref } from 'vue';

import {
  downloadCsv,
  downloadJson,
  useAsyncAction,
  useClipboard,
} from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { $t } from '../locales';
import { TASK_CSV_COLUMNS, useTasksStore } from '../stores/tasks';

export interface TaskUndoSnapshot {
  id: string;
  progress: number;
  status: Task['status'];
}

export function useTasksOverviewActions() {
  const store = useTasksStore();
  const kernel = useKernel();
  const { execute } = useAsyncAction();
  const { copiedField: copiedId, copyToClipboard } = useClipboard();

  const inspectorOpen = ref(false);
  const inspectorMode = ref<'create' | 'edit'>('edit');
  const activeTaskId = ref<null | string>(null);
  const activeTask = computed<null | Task>(() =>
    activeTaskId.value
      ? (store.tasks.find((t) => t.id === activeTaskId.value) ?? null)
      : null,
  );

  const pendingDelete = ref<null | {
    clearSelection?: () => void;
    ids: string[];
  }>(null);
  const deleteDialogOpen = ref(false);
  const deleting = ref(false);

  const undoDone = ref<null | {
    count: number;
    key: number;
    snapshots: TaskUndoSnapshot[];
  }>(null);
  const undoingDone = ref(false);
  let undoDoneSeq = 0;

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
      () => store.syncFromGateway(),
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

  return {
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
  };
}

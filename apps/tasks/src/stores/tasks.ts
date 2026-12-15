import type { CsvColumn } from '@operon/common-ui';
import type { KernelApiContext } from '@operon/kernel';

import type { LinkedBrowserOption } from '../api/tasks';
import type { Task, TaskDraft } from '../tasks/data/schema';

import { computed, ref } from 'vue';

import { toCsvString } from '@operon/common-ui';
import {
  createKernelGatewayClient,
  subscribeGatewayEvents,
  useKernel,
} from '@operon/kernel';

import { defineStore } from 'pinia';

import { assignees } from '../tasks/data/data';
import rawTasks from '../tasks/data/tasks.json';

const RELATIVE_TIMES = [
  '12m ago',
  '1h ago',
  '3h ago',
  'Yesterday',
  '2d ago',
  '4d ago',
  'Nov 06',
  'Nov 02',
];

function deriveProgress(status: string, index: number): number {
  if (status === 'done') return 100;
  if (status === 'canceled' || status === 'backlog') return 0;
  if (status === 'todo') return index % 2 === 0 ? 0 : 25;
  const inProgressSteps = [25, 50, 75] as const;
  return inProgressSteps[index % inProgressSteps.length] ?? 50;
}

export function hydrateSeedTasks(): Task[] {
  return rawTasks.map((item, index) => ({
    ...item,
    assignee: assignees[index % assignees.length]?.value ?? 'linh',
    browserId: null,
    browserName: null,
    favorite: index < 4 || (item.priority === 'high' && index % 9 === 0),
    progress: deriveProgress(item.status, index),
    updatedAt: RELATIVE_TIMES[index % RELATIVE_TIMES.length] ?? '1h ago',
  }));
}

export const TASK_CSV_COLUMNS: readonly CsvColumn<Task>[] = [
  { key: 'id' },
  { key: 'title' },
  { key: 'status' },
  { key: 'priority' },
  { key: 'label' },
  { key: 'assignee' },
  { key: 'browserId' },
  { key: 'browserName' },
  { key: 'progress' },
  { key: 'favorite' },
  { key: 'updatedAt' },
];

export function tasksToCsv(rows: Task[]): string {
  return toCsvString(rows, TASK_CSV_COLUMNS);
}

function tryUseKernel() {
  try {
    return useKernel();
  } catch {
    return null;
  }
}

export const useTasksStore = defineStore('tasks:tasks', () => {
  const kernel = tryUseKernel();
  const gatewayApi: KernelApiContext | null =
    kernel?.api && typeof kernel.api.localGatewayFetch === 'function'
      ? kernel.api
      : null;
  const api = gatewayApi ? createKernelGatewayClient(gatewayApi) : null;

  const tasks = ref<Task[]>([]);
  const browsers = ref<LinkedBrowserOption[]>([]);
  const loading = ref(false);
  const isGatewayBacked = ref(false);
  const syncError = ref<null | string>(null);
  let seq = 9000;
  let unsubscribeSse: (() => void) | null = null;
  let refreshTimer: null | ReturnType<typeof setTimeout> = null;

  function scheduleSync() {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      void syncFromGateway().catch(() => {});
    }, 150);
  }

  function subscribeEvents() {
    if (!api || unsubscribeSse) return;
    const port = gatewayApi?.gatewayPort || 8765;
    unsubscribeSse = subscribeGatewayEvents(port, {
      onEvent: (data) => {
        if (
          data?.type === 'task_changed' ||
          data?.type === 'browser_changed' ||
          data?.type === 'workspace_switched'
        ) {
          scheduleSync();
        }
      },
    });
  }

  function unsubscribeEvents() {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    if (unsubscribeSse) {
      unsubscribeSse();
      unsubscribeSse = null;
    }
  }

  const activeWorkspaceId = computed(() => kernel?.workspace?.activeId || '');

  const metrics = computed(() => {
    const total = tasks.value.length;
    let inProgress = 0;
    let highPriority = 0;
    let done = 0;

    for (const task of tasks.value) {
      if (task.status === 'in progress') inProgress += 1;
      if (task.priority === 'high') highPriority += 1;
      if (task.status === 'done') done += 1;
    }

    const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, inProgress, highPriority, done, completionRate };
  });

  function nextTaskId(): string {
    const existing = new Set(tasks.value.map((t) => t.id));
    while (existing.has(`TASK-${seq}`)) {
      seq += 1;
    }
    const id = `TASK-${seq}`;
    seq += 1;
    return id;
  }

  function normalizeProgress(status: string, progress: number): number {
    if (status === 'done') return 100;
    if (status === 'canceled') return 0;
    return Math.max(0, Math.min(100, Math.round(progress)));
  }

  function resolveBrowserName(browserId?: null | string): null | string {
    if (!browserId) return null;
    return browsers.value.find((b) => b.id === browserId)?.name ?? null;
  }

  async function syncFromGateway() {
    if (!api) return;
    loading.value = true;
    syncError.value = null;
    try {
      const [taskList, browserList] = await Promise.all([
        api.tasks.list(activeWorkspaceId.value || undefined),
        api.browsers.list({
          scope: 'workspace',
          workspaceId: activeWorkspaceId.value || undefined,
        }),
      ]);
      tasks.value = Array.isArray(taskList) ? taskList : [];
      browsers.value = Array.isArray(browserList) ? browserList : [];
      isGatewayBacked.value = true;
    } catch (error) {
      syncError.value =
        error instanceof Error ? error.message : 'Gateway unreachable';
      throw error;
    } finally {
      loading.value = false;
    }
  }

  function createTask(draft: TaskDraft): Task {
    const browserId = draft.browserId ?? null;
    const created: Task = {
      ...draft,
      browserId,
      browserName: resolveBrowserName(browserId),
      id: nextTaskId(),
      progress: normalizeProgress(draft.status, draft.progress),
      updatedAt: 'Just now',
    };
    tasks.value = [created, ...tasks.value];
    return created;
  }

  function assertGatewayReady() {
    if (!api || !isGatewayBacked.value) {
      throw new Error(
        'Local gateway is unreachable; reconnect before saving tasks.',
      );
    }
    return api;
  }

  async function createTaskPersisted(draft: TaskDraft): Promise<Task> {
    const client = assertGatewayReady();
    const created = await client.tasks.create({
      ...draft,
      workspaceId: activeWorkspaceId.value,
    });
    tasks.value = [created, ...tasks.value];
    return created;
  }

  function updateTask(
    id: string,
    patch: Partial<Omit<Task, 'id' | 'updatedAt'>>,
  ): Task | undefined {
    let updatedItem: Task | undefined;
    tasks.value = tasks.value.map((task) => {
      if (task.id !== id) return task;
      const nextStatus = patch.status ?? task.status;
      const nextProgress = normalizeProgress(
        nextStatus,
        patch.progress ?? task.progress,
      );
      const nextBrowserId =
        patch.browserId === undefined
          ? (task.browserId ?? null)
          : patch.browserId;
      const nextBrowserName =
        patch.browserId === undefined
          ? (task.browserName ?? null)
          : resolveBrowserName(nextBrowserId);

      updatedItem = {
        ...task,
        ...patch,
        browserId: nextBrowserId,
        browserName: nextBrowserName,
        progress: nextProgress,
        updatedAt: 'Just now',
      };
      return updatedItem;
    });
    return updatedItem;
  }

  async function updateTaskPersisted(
    id: string,
    patch: Partial<TaskDraft>,
  ): Promise<Task | undefined> {
    const client = assertGatewayReady();
    const updated = await client.tasks.patch(id, patch);
    tasks.value = tasks.value.map((t) => (t.id === id ? updated : t));
    return updated;
  }

  function duplicateTask(id: string): Task | undefined {
    const idx = tasks.value.findIndex((task) => task.id === id);
    const source = idx === -1 ? undefined : tasks.value[idx];
    if (!source) return undefined;
    const copy: Task = {
      ...source,
      id: nextTaskId(),
      title: `${source.title} (Copy)`,
      updatedAt: 'Just now',
    };
    const next = [...tasks.value];
    next.splice(idx + 1, 0, copy);
    tasks.value = next;
    return copy;
  }

  async function duplicateTaskPersisted(id: string): Promise<Task | undefined> {
    const client = assertGatewayReady();
    const source = tasks.value.find((task) => task.id === id);
    if (!source) return undefined;
    const created = await client.tasks.create({
      assignee: source.assignee,
      browserId: source.browserId ?? null,
      favorite: source.favorite,
      label: source.label,
      priority: source.priority,
      progress: source.progress,
      status: source.status,
      title: `${source.title} (Copy)`,
      workspaceId: activeWorkspaceId.value,
    });
    tasks.value = [created, ...tasks.value];
    return created;
  }

  function toggleFavorite(id: string): boolean {
    const target = tasks.value.find((t) => t.id === id);
    if (!target) return false;
    const nextState = !target.favorite;
    updateTask(id, { favorite: nextState });
    return nextState;
  }

  async function toggleFavoritePersisted(id: string): Promise<boolean> {
    const target = tasks.value.find((t) => t.id === id);
    if (!target) return false;
    const nextState = !target.favorite;
    await updateTaskPersisted(id, { favorite: nextState });
    return nextState;
  }

  function bulkUpdate(
    ids: string[],
    patch: Partial<
      Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
    >,
  ): number {
    const idSet = new Set(ids);
    let count = 0;
    tasks.value = tasks.value.map((task) => {
      if (!idSet.has(task.id)) return task;
      count += 1;
      const nextStatus = patch.status ?? task.status;
      const nextBrowserId =
        patch.browserId === undefined
          ? (task.browserId ?? null)
          : patch.browserId;
      const nextBrowserName =
        patch.browserId === undefined
          ? (task.browserName ?? null)
          : resolveBrowserName(nextBrowserId);
      return {
        ...task,
        ...patch,
        browserId: nextBrowserId,
        browserName: nextBrowserName,
        progress: normalizeProgress(nextStatus, task.progress),
        updatedAt: 'Just now',
      };
    });
    return count;
  }

  async function bulkUpdatePersisted(
    ids: string[],
    patch: Partial<
      Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
    >,
  ): Promise<number> {
    const client = assertGatewayReady();
    const { count } = await client.tasks.bulkUpdate({ ids, ...patch });
    bulkUpdate(ids, patch);
    return count;
  }

  function deleteTasks(ids: string[]): number {
    const idSet = new Set(ids);
    const before = tasks.value.length;
    tasks.value = tasks.value.filter((task) => !idSet.has(task.id));
    return before - tasks.value.length;
  }

  async function deleteTasksPersisted(ids: string[]): Promise<number> {
    const client = assertGatewayReady();
    const { count } = await client.tasks.batchDelete(ids);
    deleteTasks(ids);
    return count;
  }

  function resetTasks() {
    tasks.value = hydrateSeedTasks();
  }

  return {
    activeWorkspaceId,
    browsers,
    bulkUpdate,
    bulkUpdatePersisted,
    createTask,
    createTaskPersisted,
    deleteTasks,
    deleteTasksPersisted,
    duplicateTask,
    duplicateTaskPersisted,
    isGatewayBacked,
    loading,
    metrics,
    resetTasks,
    subscribeEvents,
    syncError,
    syncFromGateway,
    tasks,
    toggleFavorite,
    toggleFavoritePersisted,
    unsubscribeEvents,
    updateTask,
    updateTaskPersisted,
  };
});

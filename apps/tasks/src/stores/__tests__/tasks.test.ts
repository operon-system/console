import { defineComponent } from 'vue';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { hydrateSeedTasks, tasksToCsv, useTasksStore } from '../tasks';

const mockFetch = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      workspace: { activeId: 'local-default' },
    }),
  };
});

describe('tasks store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('starts empty in production and supports explicit seed hydration, CRUD, bulk updates, and reset', () => {
    const store = useTasksStore();
    expect(store.tasks).toEqual([]);
    expect(store.metrics.total).toBe(0);

    store.resetTasks();
    expect(store.tasks).toHaveLength(100);
    expect(store.metrics.total).toBe(100);

    const created = store.createTask({
      title: 'Benchmark TanStack v9 faceting',
      status: 'in progress',
      priority: 'high',
      label: 'feature',
      assignee: 'linh',
      favorite: true,
      progress: 45,
    });
    expect(created.id).toMatch(/^TASK-\d+$/);
    expect(store.tasks[0]?.id).toBe(created.id);
    expect(store.metrics.total).toBe(101);

    const copy = store.duplicateTask(created.id);
    expect(copy?.title).toBe('Benchmark TanStack v9 faceting (Copy)');
    if (!copy) throw new Error('Expected duplicated task');
    expect(store.tasks).toHaveLength(102);

    const updatedCount = store.bulkUpdate([created.id, copy.id], {
      status: 'done',
    });
    expect(updatedCount).toBe(2);
    expect(store.tasks.find((t) => t.id === created.id)?.progress).toBe(100);

    const deletedCount = store.deleteTasks([created.id, copy.id]);
    expect(deletedCount).toBe(2);
    expect(store.tasks).toHaveLength(100);
  });

  it('populates tasks from gateway and records syncError instead of fake seed rows on failure', async () => {
    const sample = hydrateSeedTasks().slice(0, 2);
    mockFetch.mockImplementation(async (path: string) =>
      path.includes('/browsers') ? [] : sample,
    );

    // Mount inside component setup so inject() / useKernel() binds cleanly
    const { createApp, h } = await import('vue');
    let store!: ReturnType<typeof useTasksStore>;
    const app = createApp(
      defineComponent({
        setup() {
          store = useTasksStore();
          return () => h('div');
        },
      }),
    );
    app.use(createPinia());
    const host = document.createElement('div');
    app.mount(host);

    await store.syncFromGateway();
    expect(store.syncError).toBeNull();
    expect(store.tasks).toHaveLength(2);
    expect(store.isGatewayBacked).toBe(true);

    mockFetch.mockRejectedValueOnce(new Error('Connection refused'));
    await expect(store.syncFromGateway()).rejects.toThrow('Connection refused');
    expect(store.syncError).toBe('Connection refused');

    app.unmount();
  });

  it('escapes quotes and commas in CSV output', () => {
    const csv = tasksToCsv([
      {
        id: 'TASK-1',
        title: 'Fix "edge", retry',
        status: 'done',
        priority: 'high',
        label: 'bug',
        assignee: 'alex',
        browserId: 'prf_1',
        browserName: 'Stealth 1',
        progress: 100,
        favorite: false,
        updatedAt: 'Just now',
      },
    ]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      'TASK-1,"Fix ""edge"", retry",done,high,bug,alex,prf_1,Stealth 1,100,false,Just now',
    );
  });
});

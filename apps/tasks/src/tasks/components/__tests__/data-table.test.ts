import { createApp, h, nextTick } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';

import { hydrateSeedTasks } from '../../../stores/tasks';
import TasksOverviewView from '../../../views/index.vue';

const mockSeedTasks = hydrateSeedTasks().slice(0, 15);

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: {
        gatewayPort: 8765,
        localGatewayFetch: vi.fn(async (path: string) =>
          path.includes('/browsers') ? [] : mockSeedTasks,
        ),
      },
      auth: { roles: ['local_operator'] },
      events: { notify: vi.fn() },
    }),
  };
});

describe('tasks overview view full DOM rendering', () => {
  it('mounts header, compact metrics, toolbar, 10 table rows, and sticky sheet footer cleanly', async () => {
    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(TasksOverviewView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.config.errorHandler = (err) => {
      errors.push(err);
    };
    app.mount(host);

    await vi.waitFor(() => {
      expect(host.querySelectorAll('tbody tr').length).toBe(10);
    });
    expect(errors).toEqual([]);
    expect(host.textContent).toContain('All Issues');
    expect(host.textContent).toContain('Linh Nguyen');
    expect(
      host.querySelector('[data-testid="tasks-status-footer"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-testid="footer-rows-ratio"]')?.textContent,
    ).toContain('10 / 15');

    // Click "+ New Task" and verify Sheet + sticky Footer buttons render cleanly
    const newTaskBtn = [...host.querySelectorAll('button')].find((btn) =>
      btn.textContent?.includes('New Task'),
    );
    expect(newTaskBtn).toBeDefined();
    newTaskBtn?.click();
    await nextTick();

    expect(document.body.textContent).toContain('Pin to favorites');
    expect(document.body.textContent).toContain('Create Task');
    expect(document.body.textContent).toContain('Cancel');
    expect(errors).toEqual([]);

    app.unmount();
    host.remove();
  });
});

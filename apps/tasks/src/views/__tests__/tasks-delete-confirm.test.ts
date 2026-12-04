// @vitest-environment happy-dom
import { createApp, h } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hydrateSeedTasks } from '../../stores/tasks';
import TasksOverviewView from '../index.vue';

const { daemonFetchMock } = vi.hoisted(() => ({
  daemonFetchMock: vi.fn(async (path: string) => {
    if (path.includes('/browsers')) return [];
    if (path.includes('/batch/delete')) return { count: 1 };
    return hydrateSeedTasks().slice(0, 3);
  }),
}));

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: {
        daemonPort: 8765,
        localDaemonFetch: daemonFetchMock,
      },
      auth: { hasCloudAuth: false, roles: ['local_operator'] },
      events: { notify: vi.fn() },
    }),
  };
});

describe('tasks delete confirmation guard', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  it('requires AlertDialog confirmation before invoking deleteTasksPersisted', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(TasksOverviewView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.mount(host);

    let checkbox: HTMLElement | null = null;
    await vi.waitFor(() => {
      checkbox = host.querySelector<HTMLElement>(
        'tbody tr .vxe-cell--checkbox',
      );
      expect(checkbox).not.toBeNull();
    });

    // Click row checkbox to show bulk bar and trigger bulk Delete button
    if (!checkbox) throw new Error('Row selection checkbox missing');
    (checkbox as HTMLElement).dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );

    let bulkDeleteBtn: HTMLButtonElement | undefined;
    await vi.waitFor(() => {
      bulkDeleteBtn = [
        ...host.querySelectorAll<HTMLButtonElement>('button'),
      ].find(
        (btn) =>
          btn.textContent?.includes('Delete') ||
          btn.textContent?.includes('common.delete'),
      );
      expect(bulkDeleteBtn).toBeDefined();
    });
    bulkDeleteBtn?.click();

    const deleteCallsBeforeConfirm = daemonFetchMock.mock.calls.filter(
      ([path]) => String(path).includes('/batch/delete'),
    );
    expect(deleteCallsBeforeConfirm).toHaveLength(0);

    let dialog: Element | null = null;
    await vi.waitFor(() => {
      dialog = document.body.querySelector('[role="alertdialog"]');
      expect(dialog).not.toBeNull();
    });
    if (!dialog) throw new Error('AlertDialog missing');
    const confirmBtn = (dialog as Element).querySelector<HTMLButtonElement>(
      '[data-slot="alert-dialog-action"]',
    );
    expect(confirmBtn).not.toBeNull();
    expect(confirmBtn?.disabled).toBe(false);
    confirmBtn?.click();

    await vi.waitFor(() => {
      expect(daemonFetchMock.mock.calls.map(([path]) => path)).toContain(
        '/api/v1/tasks/batch/delete',
      );
    });

    app.unmount();
  });
});

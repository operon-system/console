// @vitest-environment happy-dom
import { createApp, h, nextTick } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hydrateSeedTasks } from '../../stores/tasks';
import TasksOverviewView from '../index.vue';

const { gatewayFetchMock } = vi.hoisted(() => ({
  gatewayFetchMock: vi.fn(async (path: string) => {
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
        gatewayPort: 8765,
        localGatewayFetch: gatewayFetchMock,
      },
      auth: { roles: ['local_operator'] },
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

    // Click row checkbox to enable toolbar bulk trigger, then open dropdown and click Delete
    if (!checkbox) throw new Error('Row selection checkbox missing');
    (checkbox as HTMLElement).dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );

    let bulkTrigger: HTMLButtonElement | null = null;
    await vi.waitFor(() => {
      bulkTrigger = host.querySelector<HTMLButtonElement>(
        '[data-testid="vxe-bulk-trigger"]',
      );
      expect(bulkTrigger).not.toBeNull();
      expect(bulkTrigger?.disabled).toBe(false);
    });
    (bulkTrigger as unknown as HTMLButtonElement).dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 }),
    );
    (bulkTrigger as unknown as HTMLButtonElement).click();
    await nextTick();
    await nextTick();

    let bulkDeleteItem: HTMLElement | null = null;
    await vi.waitFor(() => {
      bulkDeleteItem = document.body.querySelector<HTMLElement>(
        '[data-testid="vxe-bulk-delete"]',
      );
      expect(bulkDeleteItem).not.toBeNull();
    });
    (bulkDeleteItem as unknown as HTMLElement).click();

    const deleteCallsBeforeConfirm = gatewayFetchMock.mock.calls.filter(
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
      expect(gatewayFetchMock.mock.calls.map(([path]) => path)).toContain(
        '/api/v1/tasks/batch/delete',
      );
    });

    app.unmount();
  });
});

// @vitest-environment happy-dom
import { createApp, h, nextTick } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hydrateSeedTasks } from '../../stores/tasks';
import TasksOverviewView from '../index.vue';

const seedTasks = hydrateSeedTasks()
  .filter((t) => t.status !== 'done')
  .slice(0, 3);

const { gatewayFetchMock } = vi.hoisted(() => ({
  gatewayFetchMock: vi.fn(async (path: string, init?: { body?: string }) => {
    if (path.includes('/browsers')) return [];
    if (path.includes('/tasks/bulk')) return { count: 1 };
    if (init?.body) {
      const patch = JSON.parse(init.body) as Record<string, unknown>;
      return {
        ...hydrateSeedTasks().find((t) => t.status !== 'done'),
        ...patch,
      };
    }
    return hydrateSeedTasks()
      .filter((t) => t.status !== 'done')
      .slice(0, 3);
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

describe('tasks mark done undo bar', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  it('shows ActionUndoBar after marking tasks done and restores previous status/progress on Undo', async () => {
    const first = seedTasks[0];
    if (!first) throw new Error('Expected unfinished seed task');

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

    (checkbox as unknown as HTMLElement).dispatchEvent(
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

    let markDoneItem: HTMLElement | null = null;
    await vi.waitFor(() => {
      markDoneItem = document.body.querySelector<HTMLElement>(
        '[data-testid="vxe-bulk-mark-done"]',
      );
      expect(markDoneItem).not.toBeNull();
    });
    (markDoneItem as unknown as HTMLElement).click();

    await vi.waitFor(() => {
      expect(gatewayFetchMock.mock.calls.map(([path]) => path)).toContain(
        '/api/v1/tasks/bulk',
      );
    });

    let undoBtn: HTMLButtonElement | null = null;
    await vi.waitFor(() => {
      expect(
        host.querySelector('[data-testid="action-undo-bar"]'),
      ).not.toBeNull();
      expect(
        host.querySelector('[data-testid="action-undo-label"]')?.textContent,
      ).toContain('1');
      undoBtn = host.querySelector<HTMLButtonElement>(
        '[data-testid="action-undo-btn"]',
      );
      expect(undoBtn).not.toBeNull();
    });

    (undoBtn as unknown as HTMLButtonElement).click();

    await vi.waitFor(() => {
      const patchCall = gatewayFetchMock.mock.calls.find(
        ([path, init]) =>
          String(path).endsWith(`/api/v1/tasks/${first.id}`) &&
          Boolean(init?.body),
      );
      expect(patchCall).toBeDefined();
      expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
        progress: first.progress,
        status: first.status,
      });
    });

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="action-undo-bar"]')).toBeNull();
    });

    app.unmount();
  });
});

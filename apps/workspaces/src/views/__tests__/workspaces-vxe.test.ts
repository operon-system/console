// @vitest-environment happy-dom
import { createApp, h, nextTick, reactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import WorkspacesView from '../index.vue';

const switchWorkspaceMock = vi.fn((id: string) => {
  mockWorkspaceState.activeId = id;
});
const deleteWorkspaceMock = vi.fn(async (id: string) => {
  mockWorkspaceState.items = mockWorkspaceState.items.filter(
    (w) => w.id !== id,
  );
});

const mockWorkspaceState = reactive({
  activeId: 'local-default',
  activeName: 'Local Workspace',
  activeSlug: 'local',
  createWorkspace: vi.fn(),
  deleteWorkspace: deleteWorkspaceMock,
  isLoading: false,
  items: [
    {
      avatarUrl: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      createdBy: 'local',
      id: 'local-default',
      name: 'Local Workspace',
      slug: 'local',
      status: 'active' as const,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      avatarUrl: null,
      createdAt: '2026-01-02T00:00:00.000Z',
      createdBy: 'local',
      id: 'local-alpha',
      name: 'Alpha Studio',
      slug: 'alpha-studio',
      status: 'active' as const,
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
  ],
  refresh: vi.fn(async () => mockWorkspaceState.items),
  switchWorkspace: switchWorkspaceMock,
  updateWorkspace: vi.fn(),
});

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      auth: { roles: ['local_operator'] },
      events: { notify: vi.fn() },
      workspace: mockWorkspaceState,
    }),
  };
});

describe('workspaces OperonVxeGrid view', () => {
  beforeEach(() => {
    mockWorkspaceState.activeId = 'local-default';
    mockWorkspaceState.items = [
      {
        avatarUrl: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        createdBy: 'local',
        id: 'local-default',
        name: 'Local Workspace',
        slug: 'local',
        status: 'active',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        avatarUrl: null,
        createdAt: '2026-01-02T00:00:00.000Z',
        createdBy: 'local',
        id: 'local-alpha',
        name: 'Alpha Studio',
        slug: 'alpha-studio',
        status: 'active',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ];
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  it('mounts OperonVxeGrid, KPI cards, and switches active workspace from row action', async () => {
    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: WorkspacesView, name: 'Workspaces', path: '/workspaces' },
        {
          component: { template: '<div />' },
          name: 'WorkspaceDetail',
          path: '/workspaces/:id',
        },
      ],
    });
    await router.push('/workspaces');

    const app = createApp({ render: () => h(WorkspacesView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.use(router);
    app.config.errorHandler = (error) => errors.push(error);
    app.mount(host);

    await vi.waitFor(() => {
      expect(host.querySelectorAll('tbody tr')).toHaveLength(2);
    });

    expect(errors).toEqual([]);
    expect(host.textContent).toContain('Alpha Studio');
    expect(host.textContent).toContain('alpha-studio');

    const activateBtn = [
      ...host.querySelectorAll<HTMLButtonElement>('button'),
    ].find(
      (btn) =>
        btn.textContent?.includes('common.activate') ||
        btn.textContent?.includes('Activate'),
    );
    expect(activateBtn).toBeDefined();
    activateBtn?.click();

    expect(switchWorkspaceMock).toHaveBeenCalledWith('local-alpha');

    // Select second row to verify bulk delete confirmation dialog appears
    const checkboxes = host.querySelectorAll<HTMLElement>(
      'tbody tr .vxe-cell--checkbox',
    );
    expect(checkboxes).toHaveLength(2);
    checkboxes[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    let bulkTrigger: HTMLButtonElement | null = null;
    await vi.waitFor(() => {
      bulkTrigger = host.querySelector<HTMLButtonElement>(
        '[data-testid="vxe-bulk-trigger"]',
      );
      expect(bulkTrigger).not.toBeNull();
    });

    (bulkTrigger as HTMLButtonElement | null)?.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 }),
    );
    (bulkTrigger as HTMLButtonElement | null)?.click();
    await nextTick();
    await nextTick();

    const bulkDeleteItem = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-bulk-delete"]',
    );
    expect(bulkDeleteItem).not.toBeNull();
    bulkDeleteItem?.click();

    await vi.waitFor(() => {
      expect(
        document.body.querySelector('[role="alertdialog"]'),
      ).not.toBeNull();
    });

    app.unmount();
  });
});

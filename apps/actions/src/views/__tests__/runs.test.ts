import { createApp, h, nextTick, ref } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ActionsRunsView from '../runs.vue';

const mockFetch = vi.fn();
const mockNotifyPush = vi.fn();
const mockPush = vi.fn();
const mockConfirm = vi.fn(
  async (opts: {
    beforeClose?: (ctx: { isConfirm: boolean }) => Promise<boolean>;
  }) => {
    await opts.beforeClose?.({ isConfirm: true });
  },
);

vi.mock('@operon/common-ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/common-ui')>();
  return {
    ...actual,
    confirm: (opts: {
      beforeClose?: (ctx: { isConfirm: boolean }) => Promise<boolean>;
    }) => mockConfirm(opts),
  };
});

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useGatewayHeartbeat: () => ({
      checkNow: vi.fn(),
      isHealthy: ref(true),
      isInitialChecking: ref(false),
    }),
    useKernel: () => ({
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      events: { navigate: vi.fn(), notify: vi.fn() },
      notifications: {
        getPermission: async () => 'default',
        platform: 'web',
        push: mockNotifyPush,
        requestPermission: async () => 'default',
      },
    }),
  };
});

describe('actions runs view with OperonVxeGrid', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockResolvedValue({
      cache: {},
      files: [],
      logsDir: '~/.operon/logs/ci',
      runnerAvailable: true,
      runningRunIds: [],
      runningSuites: [],
      runsHistory: [
        {
          content: '=== local-ci: core ===\n[PASS] cargo fmt (2.0s)',
          durationSeconds: 12,
          finishedAt: '2026-11-26T08:40:29.647Z',
          gitRef: 'main @ 91366ae5',
          jobId: 'rust-check',
          logFile: 'run-7.log',
          runId: 'run-uuid-1',
          runNumber: 7,
          startedAt: '2026-11-26T08:40:17.647Z',
          status: 'pass',
          target: 'core',
          title: 'CI: rust workspace (rust-check)',
          workflowId: 'ci',
        },
      ],
      workflows: [
        {
          category: 'ci',
          file: '.github/workflows/ci.yml',
          id: 'ci',
          jobs: [
            {
              id: 'rust-check',
              localSuite: 'core',
              name: 'Rust Check',
              needs: [],
              runsOn: 'ubuntu-latest',
              steps: [],
              workingDirectory: null,
            },
          ],
          name: 'CI: rust workspace',
          triggers: ['push'],
        },
      ],
    });
  });

  it('renders run slots in OperonVxeGrid and navigates on row cell click', async () => {
    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(ActionsRunsView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);

    await vi.waitFor(() => {
      expect(host.textContent).toContain('#7');
      expect(host.textContent).toContain('CI: rust workspace (rust-check)');
      expect(host.textContent).toContain('main @ 91366ae5');
    });

    const header = host.querySelector('[data-layout-region="page-header"]');
    expect(header).not.toBeNull();
    expect(header?.textContent).not.toContain('actions.gateway_unreachable');
    expect(header?.textContent).toContain('actions.run_btn');
    expect(header?.textContent).toContain('actions.clear_all_btn');
    expect(
      host.querySelector('[data-testid="vxe-grid-footer"]')?.textContent,
    ).toContain('common.total');

    expect(host.querySelector('[data-slot="queue"]')).toBeNull();
    expect(host.querySelector('[data-slot="card"]')).toBeNull();

    const durationCell = host.querySelector(
      'tbody tr td:nth-child(5)',
    ) as HTMLElement | null;
    durationCell?.click();
    await nextTick();
    expect(mockPush).not.toHaveBeenCalled();

    const runBtn = host.querySelector(
      'tbody tr td:nth-child(2) button',
    ) as HTMLButtonElement | null;
    expect(runBtn).not.toBeNull();
    runBtn?.click();
    await nextTick();

    expect(mockPush).toHaveBeenCalledWith({
      name: 'ActionsRunDetail',
      params: { runId: 'run-uuid-1' },
    });
    expect(errors).toEqual([]);

    app.unmount();
    host.remove();
  });

  it('supports checkbox selection and bulk deletion via OperonVxeToolbar', async () => {
    mockFetch.mockImplementation(
      async (_endpoint: string, options?: RequestInit) => {
        if (options?.method === 'DELETE') {
          return { deleted: 1 };
        }
        return {
          cache: {},
          files: [],
          logsDir: '~/.operon/logs/ci',
          runnerAvailable: true,
          runningRunIds: [],
          runningSuites: [],
          runsHistory: [
            {
              content: '',
              durationSeconds: 12,
              finishedAt: '2026-11-26T08:40:29.647Z',
              gitRef: 'main @ 91366ae5',
              jobId: 'rust-check',
              logFile: 'run-7.log',
              runId: 'run-uuid-1',
              runNumber: 7,
              startedAt: '2026-11-26T08:40:17.647Z',
              status: 'pass',
              target: 'core',
              title: 'CI: rust workspace (rust-check)',
              workflowId: 'ci',
            },
          ],
          workflows: [],
        };
      },
    );

    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(ActionsRunsView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.mount(host);

    await vi.waitFor(() => {
      expect(host.textContent).toContain('#7');
    });

    const checkbox = host.querySelector(
      'tbody tr .vxe-cell--checkbox',
    ) as HTMLElement | null;
    expect(checkbox).not.toBeNull();
    checkbox?.click();
    await nextTick();

    expect(mockPush).not.toHaveBeenCalled();

    let bulkTrigger: HTMLElement | null = null;
    await vi.waitFor(() => {
      bulkTrigger = host.querySelector('[data-testid="vxe-bulk-trigger"]');
      expect(bulkTrigger).not.toBeNull();
    });

    (bulkTrigger as HTMLElement | null)?.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 }),
    );
    (bulkTrigger as HTMLElement | null)?.click();
    await nextTick();
    await nextTick();

    const deleteItem = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-bulk-delete"]',
    );
    expect(deleteItem).not.toBeNull();
    deleteItem?.click();

    await vi.waitFor(() => {
      expect(mockConfirm).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/v1/system/ci-logs/run-uuid-1',
        expect.objectContaining({ method: 'DELETE' }),
      );
    });

    app.unmount();
    host.remove();
  });

  it('keeps header actions visible with disabled Run/Clear when runnerAvailable is false and history is empty', async () => {
    mockFetch.mockResolvedValue({
      cache: {},
      files: [],
      logsDir: null,
      runnerAvailable: false,
      runningRunIds: [],
      runningSuites: [],
      runsHistory: [],
      workflows: [],
    });

    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(ActionsRunsView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.mount(host);

    await vi.waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });
    await nextTick();
    await nextTick();

    await vi.waitFor(() => {
      const header = host.querySelector('[data-layout-region="page-header"]');
      const buttons = [...(header?.querySelectorAll('button') ?? [])];
      const runAction = buttons.find((b) =>
        b.textContent?.includes('actions.run_btn'),
      );
      expect(runAction?.title).toBe('actions.runner_unavailable');
      const refreshBtn = buttons.find(
        (b) => b.getAttribute('aria-label') === 'actions.refresh_btn',
      );
      expect(refreshBtn?.disabled).toBe(false);
    });

    const header = host.querySelector('[data-layout-region="page-header"]');
    const buttons = [...(header?.querySelectorAll('button') ?? [])];
    const runBtn = buttons.find((b) =>
      b.textContent?.includes('actions.run_btn'),
    );
    const clearBtn = buttons.find((b) =>
      b.textContent?.includes('actions.clear_all_btn'),
    );
    const refreshBtn = buttons.find(
      (b) => b.getAttribute('aria-label') === 'actions.refresh_btn',
    );

    expect(runBtn?.disabled).toBe(true);
    expect(clearBtn?.disabled).toBe(true);
    expect(refreshBtn).toBeDefined();
    expect(refreshBtn?.disabled).toBe(false);

    app.unmount();
    host.remove();
  });

  it('routes workflow load failure to notification bell without inline alert', async () => {
    mockFetch.mockRejectedValue(new Error('HTTP 500: CI logs unavailable'));

    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(ActionsRunsView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.mount(host);

    await vi.waitFor(() => {
      expect(mockNotifyPush).toHaveBeenCalledWith(
        expect.objectContaining({
          body: 'HTTP 500: CI logs unavailable',
          channels: ['in-app', 'toast'],
          id: 'actions-runs-error',
          severity: 'error',
        }),
      );
      expect(host.querySelector('[data-slot="alert"]')).toBeNull();
    });

    app.unmount();
    host.remove();
  });
});

import { createApp, h, nextTick, ref } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ActionsRunsView from '../runs.vue';

const mockFetch = vi.fn();
const mockPush = vi.fn();

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useDaemonHeartbeat: () => ({
      checkNow: vi.fn(),
      isHealthy: ref(true),
      isInitialChecking: ref(false),
    }),
    useKernel: () => ({
      api: { daemonPort: 8765, localDaemonFetch: mockFetch },
      events: { navigate: vi.fn(), notify: vi.fn(), openLoginModal: vi.fn() },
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

    expect(host.querySelector('[data-slot="queue"]')).toBeNull();
    expect(host.querySelector('[data-slot="card"]')).toBeNull();

    const cell = host.querySelector('tbody tr td') as HTMLElement | null;
    expect(cell).not.toBeNull();
    cell?.click();
    await nextTick();

    expect(mockPush).toHaveBeenCalledWith({
      name: 'ActionsRunDetail',
      params: { runId: 'run-uuid-1' },
    });
    expect(errors).toEqual([]);

    app.unmount();
    host.remove();
  });
});

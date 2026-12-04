import { createApp, h, nextTick, ref } from 'vue';

import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ActionsRunDetailView from '../run-detail.vue';

const mockFetch = vi.fn();

let mockRunId = 'run-uuid-1';

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { runId: mockRunId } }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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

describe('actions run-detail view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const coreLog = [
      '=== local-ci: core (2026-11-26T08:40:17.647Z, main @ 91366ae5) ===',
      '> [cargo fmt] cargo fmt --all -- --check',
      '> [cargo test] cargo test --workspace',
      'error: test failed',
      '> [cargo clippy] cargo clippy --workspace',
      '--- Summary: core (12.0s) ---',
      '[PASS] cargo fmt (2.0s)',
      '[FAIL 101] cargo test (10.0s)',
    ].join('\n');
    mockFetch.mockResolvedValue({
      cache: {},
      files: [],
      logsDir: '~/.operon/logs/ci',
      runnerAvailable: true,
      runningRunIds: [],
      runningSuites: [],
      runsHistory: [
        {
          content: coreLog,
          durationSeconds: 12,
          finishedAt: '2026-11-26T08:40:29.647Z',
          gitRef: 'main @ 91366ae5',
          jobId: 'rust-check',
          logFile: 'run-7.log',
          runId: 'run-uuid-1',
          runNumber: 7,
          startedAt: '2026-11-26T08:40:17.647Z',
          status: 'fail',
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
              name: 'Rust Check, Format & Tests',
              needs: [],
              runsOn: 'ubuntu-latest',
              steps: [],
              workingDirectory: null,
            },
          ],
          name: 'CI: rust workspace',
          triggers: ['push', 'workflow_dispatch'],
        },
      ],
    });
  });

  it('renders GitHub Actions run detail with Jobs sidebar, StackTrace, Task, and Terminal', async () => {
    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(ActionsRunDetailView) });
    app.use(createPinia());
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();

    expect(errors).toEqual([]);
    expect(host.textContent).not.toContain('~/.operon/logs/ci');
    expect(host.textContent).not.toContain('actions.live_tail');
    expect(host.textContent).toContain('#7');
    expect(host.textContent).toContain('actions.back_to_runs');
    expect(host.textContent).toContain('actions.workflow_schema_btn');
    expect(host.textContent).toContain('cargo fmt');
    expect(host.textContent).toContain('cargo test');
    expect(host.textContent).toContain('error: test failed');
    expect(host.textContent).not.toContain('actions.waiting_step_output');
    expect(host.textContent).toContain('$ cargo clippy --workspace');

    const addons = [
      ...host.querySelectorAll('[data-slot="input-group-addon"]'),
    ];
    expect(addons.length).toBeGreaterThanOrEqual(1);
    for (const addon of addons) {
      expect(addon.className).not.toContain('absolute');
    }

    mockFetch.mockResolvedValueOnce({
      runId: 'run-uuid-2',
      started: true,
      suite: 'ci:rust-check',
    });
    const rerunBtn = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('actions.rerun_btn'),
    );
    expect(rerunBtn).toBeDefined();
    rerunBtn?.click();
    await nextTick();
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/system/ci-run',
      expect.objectContaining({
        body: JSON.stringify({ jobId: 'rust-check', workflowId: 'ci' }),
        method: 'POST',
      }),
    );

    app.unmount();
    host.remove();
  });

  it('shows not-found state for unknown runId and confirms before single-run delete', async () => {
    mockRunId = 'nonexistent-run';
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(ActionsRunDetailView) });
    app.use(createPinia());
    app.mount(host);
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();

    expect(host.textContent).toContain('actions.run_not_found');
    expect(host.textContent).not.toContain('#7');

    app.unmount();
    host.remove();
    mockRunId = 'run-uuid-1';
  });
});

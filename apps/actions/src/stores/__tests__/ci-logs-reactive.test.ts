// @vitest-environment happy-dom
import { ref } from 'vue';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCiLogsStore } from '../ci-logs';

const mockLocalDaemonFetch = vi.fn();
const mockAttachRun = vi.fn(async () => {});
const mockDisconnect = vi.fn();
const mockPushNotification = vi.fn();
let capturedOnExit:
  | ((summary: { label: string; runId: string; status: string }) => void)
  | undefined;

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: {
        daemonPort: 8765,
        localDaemonFetch: mockLocalDaemonFetch,
      },
      events: {
        navigate: vi.fn(),
        notify: vi.fn(),
        openLoginModal: vi.fn(),
      },
      notifications: {
        getPermission: vi.fn(),
        platform: 'web',
        push: mockPushNotification,
        requestPermission: vi.fn(),
      },
    }),
    useProcessStream: (_api: unknown, options?: { onExit?: any }) => {
      capturedOnExit = options?.onExit;
      return {
        activeRunId: ref<null | string>(null),
        attachRun: mockAttachRun,
        connected: ref(true),
        disconnect: mockDisconnect,
        fullText: ref(''),
        isStreaming: ref(false),
        lines: ref([]),
        stopProcess: vi.fn(async () => {}),
      };
    },
  };
});

describe('useCiLogsStore reactive workflow run creation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a running workflow record immediately before history.json is flushed on disk', async () => {
    let historyReady = false;
    mockLocalDaemonFetch.mockImplementation(
      async (endpoint: string, init?: RequestInit) => {
        if (endpoint.startsWith('/api/v1/system/ci-logs')) {
          return {
            cache: {},
            files: [],
            logsDir: '/tmp/ci',
            runnerAvailable: true,
            runningRunIds: ['run-live-1'],
            runningSuites: ['all'],
            runsHistory: historyReady
              ? [
                  {
                    content: '',
                    durationSeconds: null,
                    finishedAt: null,
                    gitRef: 'main',
                    jobId: null,
                    jobsCount: 4,
                    logFile: 'run-1.log',
                    runId: 'run-live-1',
                    runNumber: 1,
                    startedAt: '2026-12-01T10:00:00.000Z',
                    status: 'running',
                    target: 'all',
                    title: 'all',
                    workflowId: null,
                  },
                ]
              : [],
            workflows: [],
          };
        }
        if (endpoint === '/api/v1/system/ci-run' && init?.method === 'POST') {
          return {
            runId: 'run-live-1',
            started: true,
            suite: 'all',
          };
        }
        return {};
      },
    );

    const store = useCiLogsStore();
    await store.fetchLogs(false, false);
    expect(store.runRecords).toHaveLength(0);

    const runId = await store.runWorkflow({ suite: 'all' });
    expect(runId).toBe('run-live-1');
    expect(mockAttachRun).toHaveBeenCalledWith('run-live-1');

    // Immediate reactive UI visibility even when history.json is not yet written
    expect(store.runRecords).toHaveLength(1);
    expect(store.filteredRunRecords).toHaveLength(1);
    expect(store.runRecords[0]?.runId).toBe('run-live-1');
    expect(store.runRecords[0]?.status).toBe('running');

    // Reconciles cleanly with server history without duplicates
    historyReady = true;
    await store.fetchLogs(true, false);
    expect(store.runRecords).toHaveLength(1);
    expect(store.runRecords[0]?.runId).toBe('run-live-1');
    expect(store.runRecords[0]?.jobsCount).toBe(4);

    mockLocalDaemonFetch.mockRejectedValueOnce(new Error('Runner busy (409)'));
    await expect(store.runWorkflow({ suite: 'all' })).rejects.toThrow(
      'Runner busy (409)',
    );

    capturedOnExit?.({
      label: 'CI Console',
      runId: 'run-live-1',
      status: 'succeeded',
    });
    expect(mockPushNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: ['in-app'],
        id: 'ci-run-run-live-1',
        link: '/actions/runs/run-live-1',
        severity: 'success',
      }),
    );

    capturedOnExit?.({
      label: 'CI Core',
      runId: 'run-live-2',
      status: 'failed',
    });
    expect(mockPushNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: ['in-app', 'toast'],
        id: 'ci-run-run-live-2',
        link: '/actions/runs/run-live-2',
        severity: 'error',
      }),
    );

    store.disposeStream();
  });
});

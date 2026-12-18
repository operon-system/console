import { nextTick, reactive } from 'vue';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useBrowserEventsStore } from '../browser-events';
import { useBrowsersStore } from '../browsers';
import { resetFallbackQueryClient } from '../query-client';

const mockFetch = vi.fn();
const mockWorkspaceState = reactive({
  activeId: 'local-default',
  activeName: 'Local Workspace',
  activeSlug: 'local',
  isLoading: false,
  items: [],
});

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: {
        gatewayPort: 8765,
        localGatewayFetch: mockFetch,
      },
      events: {
        navigate: vi.fn(),
        notify: vi.fn(),
      },
      workspace: mockWorkspaceState,
    }),
  };
});

const sampleBrowsers = [
  {
    createdAt: '2026-01-01T00:00:00Z',
    extensions: [],
    fingerprintConfig: {
      deviceMemoryGb: 16,
      hardwareConcurrency: 8,
      osPlatform: 'windows',
      seed: 101,
    },
    groupName: 'marketing',
    id: 'prf_1',
    isDefault: true,
    isRunning: false,
    name: 'Marketing Profile',
    proxy: 'socks5://127.0.0.1:1080',
    startupFlags: [],
    startupUrls: [],
    tags: ['sea'],
    workspaceId: 'local-default',
    timezone: 'UTC',
    updatedAt: '2026-01-01T00:00:00Z',
    userAgent: null,
  },
  {
    createdAt: '2026-01-02T00:00:00Z',
    extensions: [],
    fingerprintConfig: {
      deviceMemoryGb: 8,
      hardwareConcurrency: 4,
      osPlatform: 'macos',
      seed: 202,
    },
    groupName: 'qa',
    id: 'prf_2',
    isDefault: false,
    isRunning: true,
    name: 'QA Running',
    proxy: null,
    startupFlags: [],
    startupUrls: [],
    tags: ['vip'],
    workspaceId: 'local-default',
    timezone: 'UTC',
    updatedAt: '2026-01-02T00:00:00Z',
    userAgent: null,
  },
];

describe('useBrowsersStore', () => {
  beforeEach(() => {
    resetFallbackQueryClient();
    setActivePinia(createPinia());
    mockWorkspaceState.activeId = 'local-default';
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(sampleBrowsers);
  });

  it('fetches workspace-scoped browsers and computes stats', async () => {
    const store = useBrowsersStore();
    await store.fetchBrowsers();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/browsers?scope=workspace&workspaceId=local-default',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(store.stats).toEqual({
      direct: 1,
      proxied: 1,
      running: 1,
      total: 2,
    });
  });

  it('reacts to kernel.workspace.activeId switches and clears detailTarget', async () => {
    const store = useBrowsersStore();
    await store.fetchBrowsers();
    store.detailTarget = sampleBrowsers[0] ?? null;

    mockWorkspaceState.activeId = 'workspace-alpha';
    await nextTick();

    expect(store.detailTarget).toBeNull();
    expect(mockFetch).toHaveBeenLastCalledWith(
      '/api/v1/browsers?scope=workspace&workspaceId=workspace-alpha',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('creates, patches, and deletes browser profiles against gateway API', async () => {
    const store = useBrowsersStore();
    await store.fetchBrowsers();

    await store.createProfile({ name: 'New Profile' });
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/browsers',
      expect.objectContaining({
        body: JSON.stringify({
          name: 'New Profile',
          workspaceId: 'local-default',
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    );

    const patchedRecord = { ...sampleBrowsers[0], name: 'Renamed' };
    mockFetch.mockResolvedValueOnce(patchedRecord);
    const updated = await store.patchProfile('prf_1', { name: 'Renamed' });
    expect(updated.name).toBe('Renamed');

    mockFetch.mockResolvedValueOnce({ message: 'deleted', success: true });
    await store.removeProfile('prf_1', true);
    expect(mockFetch).toHaveBeenLastCalledWith(
      '/api/v1/browsers/prf_1?force=true',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(store.items.some((b) => b.id === 'prf_1')).toBe(false);

    mockFetch.mockResolvedValueOnce({ message: 'purged', success: true });
    await store.removeProfile('prf_2', false, true);
    expect(mockFetch).toHaveBeenLastCalledWith(
      '/api/v1/browsers/prf_2?force=false&permanent=true',
      expect.objectContaining({ method: 'DELETE' }),
    );

    mockFetch.mockResolvedValueOnce({
      browserId: 'prf_1',
      content: '[]',
      cookies: [],
      count: 0,
      format: 'json',
    });
    const cookiesRes = await store.exportCookies('prf_1', 'json');
    expect(cookiesRes.format).toBe('json');
    expect(mockFetch).toHaveBeenLastCalledWith(
      '/api/v1/browsers/prf_1/cookies?format=json',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('tracks live SSE status, patches running state in-place, and stops all sessions', async () => {
    const store = useBrowsersStore();
    const eventsStore = useBrowserEventsStore();
    await store.fetchBrowsers();

    store.patchRunningStateFromSse({
      debuggingPort: 9222,
      id: 'prf_1',
      pid: 4242,
      type: 'browser_running',
      wsUrl: 'ws://127.0.0.1:9222/devtools/browser/abc',
    });

    const running = store.items.find((b) => b.id === 'prf_1');
    expect(running?.isRunning).toBe(true);
    expect(running?.pid).toBe(4242);
    expect(running?.debuggingPort).toBe(9222);

    store.patchRunningStateFromSse({ all: true, type: 'browser_stopped' });
    expect(store.items.every((b) => !b.isRunning)).toBe(true);

    mockFetch.mockResolvedValueOnce({ message: 'killed', success: true });
    await store.killAllSessions();
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/browsers/sessions',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(eventsStore.sseStatus).toBe('connecting');
    expect(eventsStore.liveEvents).toHaveLength(1);
    expect(eventsStore.liveEvents[0]?.action).toBe('kill_all');
    eventsStore.clearLiveEvents();
    expect(eventsStore.liveEvents).toEqual([]);
  });

  it('batches start/stop operations with a single list refresh per batch', async () => {
    const store = useBrowsersStore();
    await store.fetchBrowsers();
    mockFetch.mockClear();

    const firstBrowser = sampleBrowsers[0];
    const secondBrowser = sampleBrowsers[1];
    if (!firstBrowser || !secondBrowser) {
      throw new Error('Missing sampleBrowsers fixtures');
    }

    const stoppedProfiles = [
      firstBrowser,
      { ...firstBrowser, id: 'prf_3', isRunning: false },
    ];
    mockFetch.mockResolvedValue([]);
    const launchRes = await store.batchLaunchSelected(stoppedProfiles);

    expect(launchRes).toEqual({
      errors: [],
      firstFailure: null,
      skipReasons: [],
      skippedCap: 0,
      started: 2,
      total: 2,
    });
    const listCallsAfterLaunch = mockFetch.mock.calls.filter(
      ([url]) => typeof url === 'string' && url.startsWith('/api/v1/browsers?'),
    );
    expect(listCallsAfterLaunch).toHaveLength(1);

    mockFetch.mockClear();
    const runningProfiles = [
      secondBrowser,
      { ...secondBrowser, id: 'prf_4', isRunning: true },
    ];
    mockFetch.mockResolvedValue([]);
    const stopRes = await store.batchStopSelected(runningProfiles);

    expect(stopRes).toEqual({ stopped: 2, total: 2 });
    const listCallsAfterStop = mockFetch.mock.calls.filter(
      ([url]) => typeof url === 'string' && url.startsWith('/api/v1/browsers?'),
    );
    expect(listCallsAfterStop).toHaveLength(1);
  });

  it('calls backend POST /api/v1/browsers/batch once for createProfilesBatch', async () => {
    const store = useBrowsersStore();
    mockFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/api/v1/browsers/batch' && init?.method === 'POST') {
        return {
          count: 3,
          created: sampleBrowsers.slice(0, 2),
          success: true,
        };
      }
      return [];
    });

    const onProgress = vi.fn();
    const res = await store.createProfilesBatch(
      { count: 3, namePrefix: 'Batch', osPlatform: 'auto' },
      onProgress,
    );

    expect(res.failed).toBe(0);
    expect(res.created).toHaveLength(2);
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/browsers/batch',
      expect.objectContaining({
        body: JSON.stringify({
          count: 3,
          namePrefix: 'Batch',
          osPlatform: 'auto',
          workspaceId: 'local-default',
        }),
        method: 'POST',
      }),
    );
  });
});

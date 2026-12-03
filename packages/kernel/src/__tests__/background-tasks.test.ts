// @vitest-environment happy-dom
import { createApp, defineComponent, nextTick, ref } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useBackgroundTasks } from '../background-tasks';
import { KERNEL_INJECTION_KEY } from '../tokens';

const { daemonStatusRef, listProcessesMock, metricsMock, subscribeMock } =
  vi.hoisted(() => ({
    daemonStatusRef: { value: 'offline' as 'checking' | 'healthy' | 'offline' },
    listProcessesMock: vi.fn(async () => []),
    metricsMock: vi.fn(async () => ({ activeRunners: 0 })),
    subscribeMock: vi.fn(() => vi.fn()),
  }));
const statusRef = ref<'checking' | 'healthy' | 'offline'>(
  daemonStatusRef.value,
);

vi.mock('../daemon-events', () => ({
  subscribeDaemonEvents: subscribeMock,
}));

vi.mock('../heartbeat', () => ({
  getDaemonStatus: () => statusRef.value,
  isNetworkUnreachableError: () => false,
}));

vi.mock('@operon/sdk', () => ({
  createDaemonEndpointFetch: () => vi.fn(),
  createOperonClient: () => ({
    browsers: { killAllSessions: vi.fn() },
    system: {
      clearProcesses: vi.fn(),
      listProcesses: listProcessesMock,
      metrics: metricsMock,
      stopProcess: vi.fn(),
    },
  }),
}));

describe('useBackgroundTasks daemon recovery', () => {
  beforeEach(() => {
    statusRef.value = 'offline';
    vi.clearAllMocks();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('connects SSE and refreshes automatically when daemon transitions from offline to healthy', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    let monitor!: ReturnType<typeof useBackgroundTasks>;
    const Comp = defineComponent({
      setup() {
        monitor = useBackgroundTasks();
        return () => null;
      },
    });

    const app = createApp(Comp);
    app.provide(KERNEL_INJECTION_KEY, {
      api: {
        daemonPort: 9876,
        localDaemonFetch: vi.fn(),
        supabaseRequest: vi.fn(),
      },
      auth: {
        accessToken: null,
        hasCloudAuth: false,
        isSuperadmin: false,
        roles: ['local_operator'],
        userId: 'local',
        workspaceId: 'local-default',
      },
      events: {
        navigate: vi.fn(),
        notify: vi.fn(),
        openLoginModal: vi.fn(),
      },
      notifications: {
        getPermission: vi.fn(),
        platform: 'web',
        push: vi.fn(),
        requestPermission: vi.fn(),
      },
      workspace: {
        activeId: 'local-default',
        activeName: 'Local',
        activeSlug: 'local',
        createWorkspace: vi.fn(),
        deleteWorkspace: vi.fn(),
        isLoading: false,
        items: [],
        refresh: vi.fn(),
        switchWorkspace: vi.fn(),
        updateWorkspace: vi.fn(),
      },
    });
    app.mount(host);
    await nextTick();

    expect(subscribeMock).not.toHaveBeenCalled();

    statusRef.value = 'healthy';
    await nextTick();
    await Promise.resolve();

    expect(subscribeMock).toHaveBeenCalledTimes(1);
    expect(listProcessesMock).toHaveBeenCalledTimes(1);

    app.unmount();
    expect(monitor.runningCount.value).toBe(0);
  });
});

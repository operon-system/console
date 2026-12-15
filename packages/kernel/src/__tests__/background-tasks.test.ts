// @vitest-environment happy-dom
import { createApp, defineComponent, nextTick, ref } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useBackgroundTasks } from '../background-tasks';
import { KERNEL_INJECTION_KEY } from '../tokens';

const {
  clearProcessesMock,
  gatewayStatusRef,
  killAllSessionsMock,
  listProcessesMock,
  metricsMock,
  stopProcessMock,
  subscribeMock,
} = vi.hoisted(() => ({
  clearProcessesMock: vi.fn(),
  gatewayStatusRef: {
    value: 'unreachable' as 'checking' | 'healthy' | 'unreachable',
  },
  killAllSessionsMock: vi.fn(),
  listProcessesMock: vi.fn(async () => []),
  metricsMock: vi.fn(async () => ({ activeRunners: 0 })),
  stopProcessMock: vi.fn(),
  subscribeMock: vi.fn(() => vi.fn()),
}));
const statusRef = ref<'checking' | 'healthy' | 'unreachable'>(
  gatewayStatusRef.value,
);

vi.mock('../gateway-events', () => ({
  subscribeGatewayEvents: subscribeMock,
}));

vi.mock('../heartbeat', () => ({
  getGatewayStatus: () => statusRef.value,
  isNetworkUnreachableError: () => false,
}));

vi.mock('@operon/sdk', () => ({
  createGatewayEndpointFetch: () => vi.fn(),
  createOperonClient: () => ({
    browsers: { killAllSessions: killAllSessionsMock },
    system: {
      clearProcesses: clearProcessesMock,
      listProcesses: listProcessesMock,
      metrics: metricsMock,
      stopProcess: stopProcessMock,
    },
  }),
}));

describe('useBackgroundTasks gateway recovery', () => {
  beforeEach(() => {
    statusRef.value = 'unreachable';
    vi.clearAllMocks();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('connects SSE and refreshes automatically when gateway transitions from unreachable to healthy', async () => {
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
        gatewayPort: 9876,
        localGatewayFetch: vi.fn(),
      },
      auth: {
        accessToken: null,
        isSuperadmin: false,
        roles: ['local_operator'],
        userId: 'local',
        workspaceId: 'local-default',
      },
      events: {
        navigate: vi.fn(),
        notify: vi.fn(),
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

  it('throws explicit errors from killProcess, clearFinished, and killAllBrowsers', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    let monitor!: ReturnType<typeof useBackgroundTasks>;
    const Comp = defineComponent({
      setup() {
        monitor = useBackgroundTasks({ autoStart: false });
        return () => null;
      },
    });

    const app = createApp(Comp);
    app.provide(KERNEL_INJECTION_KEY, {
      api: {
        gatewayPort: 9877,
        localGatewayFetch: vi.fn(),
      },
      auth: {
        accessToken: null,
        isSuperadmin: false,
        roles: ['local_operator'],
        userId: 'local',
        workspaceId: 'local-default',
      },
      events: {
        navigate: vi.fn(),
        notify: vi.fn(),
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
    } as any);
    app.mount(host);

    stopProcessMock.mockRejectedValueOnce(
      new Error('Process stop failed (500)'),
    );
    clearProcessesMock.mockRejectedValueOnce(new Error('Clear failed (503)'));
    killAllSessionsMock.mockRejectedValueOnce(
      new Error('Kill all failed (500)'),
    );

    await expect(monitor.killProcess('run-1')).rejects.toThrow(
      'Process stop failed (500)',
    );
    await expect(monitor.clearFinished()).rejects.toThrow('Clear failed (503)');
    await expect(monitor.killAllBrowsers()).rejects.toThrow(
      'Kill all failed (500)',
    );

    app.unmount();
  });
});

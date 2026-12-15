// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import {
  createWorkbenchService,
  provideWorkbenchService,
} from '@operon-core/vscode-layout';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import WorkbenchPanel from '../workbench-panel.vue';

const mockProcesses = ref<Array<Record<string, unknown>>>([]);
const mockRefresh = vi.fn().mockResolvedValue(undefined);
const mockCheckNow = vi.fn().mockResolvedValue(false);

vi.mock('@xterm/xterm', () => ({
  Terminal: class MockTerminal {
    cols = 80;
    options: Record<string, unknown> = {};
    rows = 24;
    attachCustomKeyEventHandler() {}
    clear() {}
    dispose() {}
    focus() {}
    loadAddon() {}
    onData() {}
    open(el: HTMLElement) {
      el.dataset.xtermMounted = 'true';
    }
    write() {}
  },
}));

vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class MockFitAddon {
    fit() {}
  },
}));

vi.mock('@operon/preferences', () => ({
  usePreferences: () => ({ isDark: ref(true) }),
}));

vi.mock('#/kernel/gateway-token', () => ({
  getGatewayToken: vi.fn().mockResolvedValue('tok-test'),
}));

vi.mock('#/locales', () => ({
  $t: (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key,
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@operon/kernel', () => ({
  subscribeGatewayEvents: () => () => {},
  useBackgroundTasks: () => ({
    activeRunners: ref(0),
    clearFinished: vi.fn(),
    killAllBrowsers: vi.fn(),
    killingBrowsers: ref(false),
    killingId: ref(null),
    killProcess: vi.fn(),
    loading: ref(false),
    metrics: ref(null),
    processes: mockProcesses,
    refresh: mockRefresh,
    runningCount: ref(0),
    totalActiveCount: ref(0),
  }),
  useGatewayHeartbeat: () => ({
    checkNow: mockCheckNow,
    error: ref('Failed to fetch'),
    health: ref(null),
    isHealthy: ref(false),
    isProbing: ref(false),
    lastCheckedAt: ref(Date.now()),
    port: 8765,
    retryCount: ref(2),
    status: ref<'checking' | 'healthy' | 'unreachable'>('unreachable'),
  }),
  useKernel: () => ({
    api: { gatewayPort: 8765 },
  }),
}));

describe('workbenchPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProcesses.value = [];
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders Terminal, Output, Tasks, and Services tabs and switches cleanly', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    const svc = createWorkbenchService({ initialPanelVisible: true });
    let captured = svc;

    const Wrapper = defineComponent({
      setup() {
        captured = provideWorkbenchService({
          initialActivePanelTab: 'terminal',
          initialPanelVisible: true,
        });
        return () => h(WorkbenchPanel);
      },
    });

    const app = createApp(Wrapper);
    app.mount(host);
    await nextTick();
    await nextTick();

    expect(
      host.querySelector('[data-testid="panel-tab-terminal"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-testid="panel-tab-output"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-testid="panel-tab-tasks"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-testid="panel-tab-services"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-testid="panel-terminal-tab"]'),
    ).not.toBeNull();

    // Switch to services tab -> renders Services tab with gateway offline detail cleanly
    captured.setActivePanelTab('services');
    await nextTick();
    const servicesTab = host.querySelector(
      '[data-testid="panel-services-tab"]',
    );
    expect(servicesTab).not.toBeNull();
    expect(servicesTab?.textContent).toContain('127.0.0.1:8765');
    expect(servicesTab?.textContent).toContain('opn gateway start');

    // Switch to tasks tab -> triggers refresh cleanly
    captured.setActivePanelTab('tasks');
    await nextTick();
    expect(
      host.querySelector('[data-testid="panel-tasks-tab"]'),
    ).not.toBeNull();
    expect(mockRefresh).toHaveBeenCalledWith(true);

    // Switch to output tab
    captured.setActivePanelTab('output');
    await nextTick();
    expect(
      host.querySelector('[data-testid="panel-output-tab"]'),
    ).not.toBeNull();

    // Maximize & close buttons update workbench state
    host
      .querySelector<HTMLButtonElement>('[data-testid="panel-maximize-btn"]')
      ?.click();
    await nextTick();
    expect(captured.contextKeys.value.panelMaximized).toBe(true);

    host
      .querySelector<HTMLButtonElement>('[data-testid="panel-close-btn"]')
      ?.click();
    await nextTick();
    expect(captured.contextKeys.value.panelVisible).toBe(false);

    app.unmount();
    host.remove();
  });
});

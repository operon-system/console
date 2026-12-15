// @vitest-environment happy-dom
import { createApp, h, nextTick, ref } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GatewayStatusPill from '../gateway-status-pill.vue';

const mockStatus = ref<'checking' | 'healthy' | 'unreachable'>('healthy');
const mockRetryCount = ref(0);
const mockError = ref<null | string>(null);
const mockLastCheckedAt = ref<null | number>(null);
const mockHealth = ref<null | { version?: string }>({ version: '2.1.0' });
const mockIsProbing = ref(false);
const mockRunningCount = ref(0);
const mockTotalActiveCount = ref(0);
const mockActiveRunners = ref(0);
const mockOpenDrawer = vi.fn();
const mockCheckNow = vi.fn().mockResolvedValue(true);

vi.mock('@operon/kernel', () => ({
  useBackgroundTasks: () => ({
    activeRunners: mockActiveRunners,
    metrics: ref(null),
    openDrawer: mockOpenDrawer,
    runningCount: mockRunningCount,
    totalActiveCount: mockTotalActiveCount,
  }),
  useGatewayHeartbeat: () => ({
    checkNow: mockCheckNow,
    error: mockError,
    health: mockHealth,
    isProbing: mockIsProbing,
    lastCheckedAt: mockLastCheckedAt,
    port: 8765,
    retryCount: mockRetryCount,
    status: mockStatus,
  }),
}));

vi.mock('#/locales', () => ({
  $t: (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key,
}));

describe('gateway status pill and VS Code services popover', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStatus.value = 'healthy';
    mockRetryCount.value = 0;
    mockError.value = null;
    mockLastCheckedAt.value = null;
    mockHealth.value = { version: '2.1.0' };
    mockIsProbing.value = false;
    mockRunningCount.value = 0;
    mockTotalActiveCount.value = 0;
    mockActiveRunners.value = 0;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('stays quiet when healthy in header and opens services popover + background drawer', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(GatewayStatusPill) });
    app.mount(host);
    await nextTick();

    const btn = host.querySelector<HTMLButtonElement>(
      '[data-testid="header-gateway-status"]',
    );
    expect(btn).not.toBeNull();
    expect(btn?.textContent?.trim()).toBe('');

    mockTotalActiveCount.value = 2;
    await nextTick();
    expect(btn?.textContent).toContain('2');

    btn?.click();
    await nextTick();

    const popover = document.querySelector(
      '[data-testid="services-status-popover"]',
    );
    expect(popover).not.toBeNull();
    expect(popover?.textContent).toContain('127.0.0.1:8765');
    expect(popover?.textContent).toContain('v2.1.0');

    const drawerBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="services-open-tasks-drawer"]',
    );
    drawerBtn?.click();
    await nextTick();
    expect(mockOpenDrawer).toHaveBeenCalledTimes(1);

    app.unmount();
    host.remove();
  });

  it('omits (#retryCount) in statusbar trigger and shows details + recheck in popover when unreachable', async () => {
    mockStatus.value = 'unreachable';
    mockRetryCount.value = 6;
    mockError.value = 'Failed to fetch';
    mockHealth.value = null;
    mockLastCheckedAt.value = Date.now();

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () => h(GatewayStatusPill, { placement: 'statusbar' }),
    });
    app.mount(host);
    await nextTick();

    const trigger = host.querySelector<HTMLButtonElement>(
      '[data-testid="statusbar-services-trigger"]',
    );
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('{"healthy":0,"total":1}');
    expect(trigger?.textContent).not.toContain('(#6)');
    expect(trigger?.className).toContain('warning');

    trigger?.click();
    await nextTick();

    const popover = document.querySelector(
      '[data-testid="services-status-popover"]',
    );
    expect(popover).not.toBeNull();
    expect(popover?.textContent).toContain('127.0.0.1:8765');
    expect(popover?.textContent).toContain('Failed to fetch');
    expect(popover?.textContent).toContain('opn gateway start');
    expect(popover?.textContent).toContain('{"count":6}');

    const recheckBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="services-recheck-all"]',
    );
    recheckBtn?.click();
    expect(mockCheckNow).toHaveBeenCalledWith(true);

    app.unmount();
    host.remove();
  });
});

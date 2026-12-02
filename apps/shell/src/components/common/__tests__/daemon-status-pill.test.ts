// @vitest-environment happy-dom
import { createApp, h, nextTick, ref } from 'vue';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import DaemonStatusPill from '../daemon-status-pill.vue';

const mockStatus = ref<'checking' | 'healthy' | 'offline'>('healthy');
const mockRetryCount = ref(0);
const mockRunningCount = ref(0);
const mockTotalActiveCount = ref(0);
const mockOpenDrawer = vi.fn();
const mockOpenDialog = vi.fn();
const mockCheckNow = vi.fn().mockResolvedValue(true);

vi.mock('@operon/kernel', () => ({
  useBackgroundTasks: () => ({
    openDrawer: mockOpenDrawer,
    runningCount: mockRunningCount,
    totalActiveCount: mockTotalActiveCount,
  }),
  useDaemonHeartbeat: () => ({
    checkNow: mockCheckNow,
    openDialog: mockOpenDialog,
    retryCount: mockRetryCount,
    status: mockStatus,
  }),
}));

vi.mock('#/locales', () => ({
  $t: (key: string) => key,
}));

describe('header daemon status pill', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStatus.value = 'healthy';
    mockRetryCount.value = 0;
    mockRunningCount.value = 0;
    mockTotalActiveCount.value = 0;
  });

  it('stays quiet when healthy and opens background tasks drawer on click', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(DaemonStatusPill) });
    app.mount(host);
    await nextTick();

    const btn = host.querySelector<HTMLButtonElement>(
      '[data-testid="header-daemon-status"]',
    );
    expect(btn).not.toBeNull();
    expect(btn?.textContent?.trim()).toBe('');
    expect(btn?.getAttribute('title')).toContain('page.overview.daemonHealthy');

    mockTotalActiveCount.value = 2;
    await nextTick();
    expect(btn?.textContent).toContain('2');

    btn?.click();
    expect(mockOpenDrawer).toHaveBeenCalledTimes(1);
    expect(mockOpenDialog).not.toHaveBeenCalled();

    app.unmount();
    host.remove();
  });

  it('shows offline warning pill when degraded and opens connection dialog on click', async () => {
    mockStatus.value = 'offline';
    mockRetryCount.value = 3;

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(DaemonStatusPill) });
    app.mount(host);
    await nextTick();

    const btn = host.querySelector<HTMLButtonElement>(
      '[data-testid="header-daemon-status"]',
    );
    expect(btn?.textContent).toContain('page.overview.daemonOffline');
    expect(btn?.className).toContain('amber');

    btn?.click();
    expect(mockOpenDialog).toHaveBeenCalledTimes(1);
    expect(mockCheckNow).toHaveBeenCalledWith(true);
    expect(mockOpenDrawer).not.toHaveBeenCalled();

    app.unmount();
    host.remove();
  });
});

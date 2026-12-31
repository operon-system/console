import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';

import { toast } from '@operon-core/shadcn-ui';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BrowserNotificationBell from '../components/BrowserNotificationBell.vue';
import {
  GATEWAY_STATUS_NOTIFICATION_ID,
  useBrowserNotificationStore,
} from '../stores/notification';

describe('browser notification bell and store', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.restoreAllMocks();
  });

  it('persists, deduplicates by id, suppresses duplicate unread toasts, and clears items', () => {
    const warnSpy = vi.spyOn(toast, 'warning').mockImplementation(() => 1);
    const store = useBrowserNotificationStore();

    store.push({
      actionLabel: 'Connect',
      body: 'Gateway offline',
      channels: ['in-app', 'toast'],
      id: GATEWAY_STATUS_NOTIFICATION_ID,
      severity: 'warning',
      state: { action: 'gateway-connect' },
      title: 'Install local runtime',
    });
    expect(store.items).toHaveLength(1);

    store.push({
      actionLabel: 'Connect',
      body: 'Gateway still offline',
      channels: ['in-app', 'toast'],
      id: GATEWAY_STATUS_NOTIFICATION_ID,
      severity: 'warning',
      state: { action: 'gateway-connect' },
      title: 'Install local runtime',
    });

    expect(store.items).toHaveLength(1);
    expect(store.items[0]?.actionLabel).toBe('Connect');
    expect(store.unreadCount).toBe(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    const stored = JSON.parse(
      localStorage.getItem('operon-browser-notifications-v1') ?? '{}',
    );
    expect(stored.items).toHaveLength(1);

    store.markRead(GATEWAY_STATUS_NOTIFICATION_ID);
    expect(store.unreadCount).toBe(0);

    store.push({
      channels: ['in-app', 'toast'],
      id: GATEWAY_STATUS_NOTIFICATION_ID,
      severity: 'warning',
      title: 'Install local runtime',
    });
    expect(warnSpy).toHaveBeenCalledTimes(2);

    store.markAllRead();
    expect(store.unreadCount).toBe(0);

    store.openGatewayDialog();
    expect(store.gatewayDialogOpen).toBe(true);

    store.remove(GATEWAY_STATUS_NOTIFICATION_ID);
    expect(store.items).toHaveLength(0);

    store.push({ channels: ['in-app'], id: 'a', title: 'A' });
    store.clear();
    expect(store.items).toHaveLength(0);
  });

  it('renders bell only in standalone mode', async () => {
    const pinia = createPinia();
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ component: { template: '<div />' }, path: '/index' }],
    });
    await router.push('/index');
    await router.isReady();

    const embeddedHost = document.createElement('div');
    document.body.append(embeddedHost);
    const embeddedApp = createApp({
      render: () => h(BrowserNotificationBell),
    });
    embeddedApp.use(pinia);
    embeddedApp.use(router);
    embeddedApp.provide(
      KERNEL_INJECTION_KEY,
      createMockKernel(
        { standalone: false },
        { skipInitialWorkspaceRefresh: true },
      ),
    );
    embeddedApp.mount(embeddedHost);
    expect(
      embeddedHost.querySelector('[data-testid="browser-notification-bell"]'),
    ).toBeNull();
    embeddedApp.unmount();
    embeddedHost.remove();

    const standaloneHost = document.createElement('div');
    document.body.append(standaloneHost);
    const standaloneApp = createApp({
      render: () => h(BrowserNotificationBell),
    });
    standaloneApp.use(pinia);
    standaloneApp.use(router);
    standaloneApp.provide(
      KERNEL_INJECTION_KEY,
      createMockKernel(
        { standalone: true },
        { skipInitialWorkspaceRefresh: true },
      ),
    );
    standaloneApp.mount(standaloneHost);
    expect(
      standaloneHost.querySelector('[data-testid="browser-notification-bell"]'),
    ).not.toBeNull();
    standaloneApp.unmount();
    standaloneHost.remove();
  });
});

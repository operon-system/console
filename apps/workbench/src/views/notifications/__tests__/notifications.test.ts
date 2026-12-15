// @vitest-environment happy-dom
import { createApp, h, nextTick } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_REGISTRY } from '#/registry/apps';
import notificationRoutes from '#/router/routes/modules/notifications';
import openapiRoutes from '#/router/routes/modules/openapi';
import { useNotificationStore } from '#/store';

import NotificationsView from '../index.vue';

const { pushRouteMock } = vi.hoisted(() => ({
  pushRouteMock: vi.fn(),
}));

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRouter: () => ({ push: pushRouteMock }),
  };
});

vi.mock('@operon/locales', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/locales')>();
  return {
    ...actual,
    $t: (key: string) => key,
  };
});

vi.mock('#/locales', () => ({
  $t: (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key,
}));

const memoryStore = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    clear: () => memoryStore.clear(),
    getItem: (key: string) => memoryStore.get(key) ?? null,
    removeItem: (key: string) => memoryStore.delete(key),
    setItem: (key: string, value: string) => {
      memoryStore.set(key, String(value));
    },
  },
  writable: true,
});

describe('notifications route & page', () => {
  let host: HTMLDivElement | null = null;

  beforeEach(() => {
    setActivePinia(createPinia());
    memoryStore.clear();
    pushRouteMock.mockReset();
  });

  afterEach(() => {
    host?.remove();
    host = null;
  });

  it('registers /notifications as a sidebar menu route', () => {
    expect(notificationRoutes).toHaveLength(1);
    expect(notificationRoutes[0]).toMatchObject({
      meta: expect.objectContaining({
        icon: 'lucide:bell',
        order: 50,
      }),
      name: 'Notifications',
      path: '/notifications',
    });
  });

  it('orders sidebar entries from core execution through scope, security, and system', () => {
    const entries = [
      ...Object.values(APP_REGISTRY).map((item) => ({
        id: item.id,
        order: item.order,
      })),
      { id: 'notifications', order: notificationRoutes[0]?.meta?.order ?? 999 },
      { id: 'openapi', order: openapiRoutes[0]?.meta?.order ?? 999 },
    ].toSorted((a, b) => a.order - b.order);

    expect(entries.map((entry) => entry.id)).toEqual([
      'chat',
      'browsers',
      'tasks',
      'actions',
      'notifications',
      'workspaces',
      'secrets',
      'access-tokens',
      'system',
      'openapi',
    ]);
  });

  it('renders notifications in vxe grid and supports mark all read and DND toggle', async () => {
    const store = useNotificationStore();
    await store.push({
      body: 'Session started on Profile A',
      channels: ['in-app'],
      id: 'n-1',
      link: '/browsers/index',
      severity: 'warning',
      title: 'Stealth check',
    });
    await store.push({
      body: 'Task finished',
      channels: ['in-app'],
      id: 'n-2',
      severity: 'success',
      title: 'Run complete',
    });

    host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(NotificationsView) });
    setupOperonVxeTable(app);
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(host.textContent).toContain('Stealth check');
    expect(host.textContent).toContain('Run complete');

    const markAllBtn = host.querySelector(
      '[data-testid="mark-all-read-btn"]',
    ) as HTMLButtonElement | null;
    expect(markAllBtn).not.toBeNull();
    markAllBtn?.click();
    await nextTick();
    expect(store.unreadCount).toBe(0);

    const dndBtn = host.querySelector(
      '[data-testid="toggle-dnd-btn"]',
    ) as HTMLButtonElement | null;
    dndBtn?.click();
    await nextTick();
    expect(store.doNotDisturb).toBe(true);

    app.unmount();
  });
});

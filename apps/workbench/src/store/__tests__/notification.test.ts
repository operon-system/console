// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useNotificationStore } from '../notification';

const { sendDesktopNotificationMock, toastMock } = vi.hoisted(() => ({
  sendDesktopNotificationMock: vi.fn().mockResolvedValue(true),
  toastMock: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@operon-core/shadcn-ui', () => ({
  toast: toastMock,
}));

vi.mock('#/adapter/desktop/notification', () => ({
  getNotificationPermission: vi.fn().mockResolvedValue('granted'),
  requestNotificationPermission: vi.fn().mockResolvedValue('granted'),
  sendDesktopNotification: sendDesktopNotificationMock,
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

describe('useNotificationStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('pushes in-app and toast notifications by default', async () => {
    const store = useNotificationStore();

    const item = await store.push({
      body: 'Job #42 finished',
      severity: 'success',
      title: 'Workflow Completed',
    });

    expect(item).not.toBeNull();
    expect(store.items).toHaveLength(1);
    expect(store.unreadCount).toBe(1);
    expect(store.hasUnread).toBe(true);
    expect(toastMock.success).toHaveBeenCalledWith('Workflow Completed', {
      description: 'Job #42 finished',
    });
    expect(sendDesktopNotificationMock).not.toHaveBeenCalled();
  });

  it('dispatches native channel when requested', async () => {
    const store = useNotificationStore();

    await store.push({
      body: 'Gateway unreachable',
      channels: ['in-app', 'native'],
      severity: 'warning',
      title: 'Bridge Warning',
    });

    expect(store.items).toHaveLength(1);
    expect(toastMock.warning).not.toHaveBeenCalled();
    expect(sendDesktopNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'Gateway unreachable',
        title: 'Bridge Warning',
      }),
    );
  });

  it('marks read, marks all read, removes, and clears notifications', async () => {
    const store = useNotificationStore();
    const first = await store.push({ channels: ['in-app'], title: 'First' });
    await store.push({ channels: ['in-app'], title: 'Second' });

    expect(store.unreadCount).toBe(2);

    expect(first).toBeDefined();
    if (!first) return;

    store.markRead(first.id);
    expect(store.unreadCount).toBe(1);

    store.markAllRead();
    expect(store.unreadCount).toBe(0);
    expect(store.hasUnread).toBe(false);

    const third = await store.push({ channels: ['in-app'], title: 'Third' });
    const fourth = await store.push({ channels: ['in-app'], title: 'Fourth' });
    expect(store.unreadCount).toBe(2);
    expect(third).toBeDefined();
    expect(fourth).toBeDefined();
    if (!third || !fourth) return;

    store.markManyRead([third.id]);
    expect(store.unreadCount).toBe(1);
    store.removeMany([third.id, fourth.id]);
    expect(store.items).toHaveLength(2);

    store.remove(first.id);
    expect(store.items).toHaveLength(1);

    store.clear();
    expect(store.items).toHaveLength(0);
  });

  it('deduplicates notifications sharing the same id and preserves link and severity', async () => {
    const store = useNotificationStore();

    await store.push({
      channels: ['in-app'],
      id: 'job-1',
      link: '/actions/runs/job-1',
      severity: 'info',
      title: 'Running',
    });
    await store.push({
      channels: ['in-app'],
      id: 'job-1',
      link: '/actions/runs/job-1',
      severity: 'success',
      title: 'Finished',
    });

    expect(store.items).toHaveLength(1);
    expect(store.items[0]).toMatchObject({
      id: 'job-1',
      link: '/actions/runs/job-1',
      severity: 'success',
      title: 'Finished',
    });
    expect(toastMock.info).not.toHaveBeenCalled();
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('does not write notifications or DND state into browser localStorage', async () => {
    const setItemSpy = vi.spyOn(localStorage, 'setItem');
    const store = useNotificationStore();

    await store.push({ channels: ['in-app'], id: 'n-sqlite', title: 'Saved' });
    store.setDoNotDisturb(true);

    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it('suppresses duplicate toast popups for an existing unread id and forwards actionLabel', async () => {
    const store = useNotificationStore();

    await store.push({
      actionLabel: 'Inspect network',
      body: 'Proxy offline',
      channels: ['in-app', 'toast'],
      id: 'browser-launch-failure-p1',
      severity: 'error',
      title: 'Profile 1',
    });
    await store.push({
      actionLabel: 'Inspect network',
      body: 'Proxy still offline',
      channels: ['in-app', 'toast'],
      id: 'browser-launch-failure-p1',
      severity: 'error',
      title: 'Profile 1',
    });

    expect(store.items).toHaveLength(1);
    expect(store.items[0]?.actionLabel).toBe('Inspect network');
    expect(toastMock.error).toHaveBeenCalledTimes(1);

    store.markRead('browser-launch-failure-p1');
    await store.push({
      channels: ['in-app', 'toast'],
      id: 'browser-launch-failure-p1',
      severity: 'error',
      title: 'Profile 1',
    });
    expect(toastMock.error).toHaveBeenCalledTimes(2);
  });
});

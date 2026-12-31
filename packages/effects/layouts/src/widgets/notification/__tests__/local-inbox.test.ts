import { toast } from '@operon-core/shadcn-ui';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createLocalNotificationInbox } from '../local-inbox';

describe('createLocalNotificationInbox', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('persists items, deduplicates by id, and suppresses duplicate unread toasts', () => {
    const warnSpy = vi.spyOn(toast, 'warning').mockImplementation(() => 1);
    const inbox = createLocalNotificationInbox({
      storageKey: 'test-inbox-v1',
    });

    inbox.push({
      actionLabel: 'Connect',
      body: 'Offline',
      channels: ['in-app', 'toast'],
      id: 'gateway-status',
      severity: 'warning',
      title: 'Runtime offline',
    });
    expect(inbox.items.value).toHaveLength(1);
    expect(inbox.items.value[0]?.actionLabel).toBe('Connect');
    expect(inbox.unreadCount.value).toBe(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    inbox.push({
      actionLabel: 'Connect',
      body: 'Still offline',
      channels: ['in-app', 'toast'],
      id: 'gateway-status',
      severity: 'warning',
      title: 'Runtime offline',
    });
    expect(inbox.items.value).toHaveLength(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    const saved = JSON.parse(localStorage.getItem('test-inbox-v1') ?? '{}');
    expect(saved.items).toHaveLength(1);

    inbox.markRead('gateway-status');
    expect(inbox.unreadCount.value).toBe(0);

    inbox.push({
      channels: ['in-app', 'toast'],
      id: 'gateway-status',
      severity: 'warning',
      title: 'Runtime offline',
    });
    expect(warnSpy).toHaveBeenCalledTimes(2);

    inbox.setDoNotDisturb(true);
    inbox.push({
      channels: ['in-app', 'toast'],
      id: 'dnd-item',
      severity: 'warning',
      title: 'Muted',
    });
    expect(warnSpy).toHaveBeenCalledTimes(2);
    expect(inbox.items.value).toHaveLength(2);

    inbox.markAllRead();
    expect(inbox.hasUnread.value).toBe(false);

    inbox.remove('dnd-item');
    expect(inbox.items.value).toHaveLength(1);

    inbox.clear();
    expect(inbox.items.value).toHaveLength(0);
  });
});

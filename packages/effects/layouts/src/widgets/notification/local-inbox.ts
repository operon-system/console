import type { NotificationItem } from './types';

import { computed, ref } from 'vue';

import { toast } from '@operon-core/shadcn-ui';

export type LocalNotificationSeverity =
  | 'error'
  | 'info'
  | 'success'
  | 'warning';

export interface LocalNotificationPayload {
  actionLabel?: string;
  body?: string;
  channels?: ReadonlyArray<'in-app' | 'native' | 'toast'>;
  icon?: string;
  id?: string;
  link?: string;
  query?: Record<string, unknown>;
  severity?: LocalNotificationSeverity;
  state?: Record<string, unknown>;
  title: string;
}

export interface LocalNotificationInboxOptions {
  maxItems?: number;
  storageKey: string;
}

interface StoredNotificationState {
  doNotDisturb?: boolean;
  items?: NotificationItem[];
}

function readStoredState(
  storageKey: string,
  maxItems: number,
): StoredNotificationState {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const state = parsed as StoredNotificationState;
    return {
      doNotDisturb:
        typeof state.doNotDisturb === 'boolean' ? state.doNotDisturb : false,
      items: Array.isArray(state.items) ? state.items.slice(0, maxItems) : [],
    };
  } catch {
    return {};
  }
}

function writeStoredState(storageKey: string, state: StoredNotificationState) {
  try {
    globalThis.localStorage?.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore quota or storage restrictions in private browsing.
  }
}

function generateNotificationId(prefix: string): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatTimestamp(): string {
  try {
    return new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date().toISOString();
  }
}

function dispatchToast(
  severity: LocalNotificationSeverity,
  title: string,
  description?: string,
) {
  const options = description ? { description } : undefined;
  switch (severity) {
    case 'error': {
      toast.error(title, options);
      break;
    }
    case 'success': {
      toast.success(title, options);
      break;
    }
    case 'warning': {
      toast.warning(title, options);
      break;
    }
    default: {
      toast.info(title, options);
      break;
    }
  }
}

/**
 * Shared localStorage-backed notification inbox for standalone micro-apps.
 * Deduplicates entries by `id` and suppresses duplicate popup toasts while
 * an item with the same `id` is already unread in the bell.
 */
export function createLocalNotificationInbox(
  options: LocalNotificationInboxOptions,
) {
  const maxItems = options.maxItems ?? 50;
  const saved = readStoredState(options.storageKey, maxItems);
  const items = ref<NotificationItem[]>(saved.items ?? []);
  const doNotDisturb = ref<boolean>(Boolean(saved.doNotDisturb));

  const unreadCount = computed(
    () => items.value.filter((item) => !item.isRead).length,
  );
  const hasUnread = computed(() => unreadCount.value > 0);

  function persist() {
    writeStoredState(options.storageKey, {
      doNotDisturb: doNotDisturb.value,
      items: items.value.slice(0, maxItems),
    });
  }

  function push(payload: LocalNotificationPayload): NotificationItem | null {
    const channels = payload.channels ?? ['in-app', 'toast'];
    const severity: LocalNotificationSeverity = payload.severity ?? 'info';
    let created: NotificationItem | null = null;

    const id = payload.id ?? generateNotificationId(options.storageKey);
    const alreadyUnread = Boolean(
      payload.id &&
      items.value.some((existing) => existing.id === id && !existing.isRead),
    );

    if (channels.includes('in-app')) {
      created = {
        actionLabel: payload.actionLabel,
        avatar: payload.icon ?? '',
        date: formatTimestamp(),
        id,
        isRead: false,
        link: payload.link,
        message: payload.body ?? '',
        query: payload.query,
        severity,
        state: payload.state,
        title: payload.title,
      };
      items.value = [
        created,
        ...items.value.filter((existing) => existing.id !== id),
      ].slice(0, maxItems);
      persist();
    }

    if (channels.includes('toast') && !doNotDisturb.value && !alreadyUnread) {
      dispatchToast(severity, payload.title, payload.body);
    }

    return created;
  }

  function markRead(id: number | string) {
    const target = items.value.find((item) => item.id === id);
    if (target && !target.isRead) {
      target.isRead = true;
      persist();
    }
  }

  function markAllRead() {
    let changed = false;
    for (const item of items.value) {
      if (!item.isRead) {
        item.isRead = true;
        changed = true;
      }
    }
    if (changed) persist();
  }

  function remove(id: number | string) {
    const next = items.value.filter((item) => item.id !== id);
    if (next.length !== items.value.length) {
      items.value = next;
      persist();
    }
  }

  function clear() {
    if (items.value.length === 0) return;
    items.value = [];
    persist();
  }

  function setDoNotDisturb(value: boolean) {
    doNotDisturb.value = value;
    persist();
  }

  return {
    clear,
    doNotDisturb,
    hasUnread,
    items,
    markAllRead,
    markRead,
    push,
    remove,
    setDoNotDisturb,
    unreadCount,
  };
}

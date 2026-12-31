import type { InjectionKey } from 'vue';

import type { NotificationPayload, NotificationSeverity } from '@operon/kernel';
import type { NotificationItem } from '@operon/layouts';

import { computed, ref } from 'vue';

import { toast } from '@operon-core/shadcn-ui';

import { defineStore } from 'pinia';

export const BROWSER_STANDALONE_KEY: InjectionKey<boolean> =
  Symbol('browser-standalone');

export const GATEWAY_STATUS_NOTIFICATION_ID = 'browser-gateway-status';

const STORAGE_KEY = 'operon-browser-notifications-v1';
const MAX_ITEMS = 50;

interface StoredNotificationState {
  doNotDisturb?: boolean;
  items?: NotificationItem[];
}

function readStoredState(): StoredNotificationState {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const state = parsed as StoredNotificationState;
    return {
      doNotDisturb:
        typeof state.doNotDisturb === 'boolean' ? state.doNotDisturb : false,
      items: Array.isArray(state.items) ? state.items.slice(0, MAX_ITEMS) : [],
    };
  } catch {
    return {};
  }
}

function writeStoredState(state: StoredNotificationState) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or storage restrictions in private browsing.
  }
}

function generateId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `browser-notif-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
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
  severity: NotificationSeverity,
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

export const useBrowserNotificationStore = defineStore(
  'browser-notifications',
  () => {
    const saved = readStoredState();
    const items = ref<NotificationItem[]>(saved.items ?? []);
    const doNotDisturb = ref<boolean>(Boolean(saved.doNotDisturb));
    const gatewayDialogOpen = ref<boolean>(false);

    const unreadCount = computed(
      () => items.value.filter((item) => !item.isRead).length,
    );
    const hasUnread = computed(() => unreadCount.value > 0);

    function persist() {
      writeStoredState({
        doNotDisturb: doNotDisturb.value,
        items: items.value.slice(0, MAX_ITEMS),
      });
    }

    function push(payload: NotificationPayload): NotificationItem | null {
      const channels = payload.channels ?? ['in-app', 'toast'];
      const severity: NotificationSeverity = payload.severity ?? 'info';
      let created: NotificationItem | null = null;

      const id = payload.id ?? generateId();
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
        ].slice(0, MAX_ITEMS);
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

    function openGatewayDialog() {
      gatewayDialogOpen.value = true;
    }

    return {
      clear,
      doNotDisturb,
      gatewayDialogOpen,
      hasUnread,
      items,
      markAllRead,
      markRead,
      openGatewayDialog,
      push,
      remove,
      setDoNotDisturb,
      unreadCount,
    };
  },
);

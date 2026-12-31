import type { NotificationPayload, NotificationSeverity } from '@operon/kernel';
import type { NotificationItem } from '@operon/layouts';

import { computed, ref } from 'vue';

import { toast } from '@operon-core/shadcn-ui';

import { defineStore } from 'pinia';

import { readStorageJson, writeStorageJson } from '../utils/storage';

const STORAGE_KEY = 'operon-quiz-notifications-v1';
const MAX_ITEMS = 50;

type StoredState = Record<string, unknown> & {
  doNotDisturb?: boolean;
  items?: NotificationItem[];
};

function isStoredState(value: Record<string, unknown>): value is StoredState {
  return (
    (value.items === undefined || Array.isArray(value.items)) &&
    (value.doNotDisturb === undefined ||
      typeof value.doNotDisturb === 'boolean')
  );
}

function generateId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `quiz-notif-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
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

export const useQuizNotificationStore = defineStore(
  'quiz-notifications',
  () => {
    const saved = readStorageJson(STORAGE_KEY, isStoredState);
    const items = ref<NotificationItem[]>(
      Array.isArray(saved?.items) ? saved.items.slice(0, MAX_ITEMS) : [],
    );
    const doNotDisturb = ref<boolean>(Boolean(saved?.doNotDisturb));
    const voiceGuideOpen = ref<boolean>(false);

    const unreadCount = computed(
      () => items.value.filter((item) => !item.isRead).length,
    );
    const hasUnread = computed(() => unreadCount.value > 0);

    function persist() {
      writeStorageJson(STORAGE_KEY, {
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

    function openVoiceGuide() {
      voiceGuideOpen.value = true;
    }

    return {
      clear,
      doNotDisturb,
      hasUnread,
      items,
      markAllRead,
      markRead,
      openVoiceGuide,
      push,
      remove,
      setDoNotDisturb,
      unreadCount,
      voiceGuideOpen,
    };
  },
);

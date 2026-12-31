import type {
  NotificationPayload,
  NotificationPermissionState,
  NotificationSeverity,
} from '@operon/kernel';
import type { NotificationItem } from '@operon/layouts';
import type { StoredNotification } from '@operon/sdk';

import { computed, ref } from 'vue';

import { createKernelGatewayClient } from '@operon/kernel';

import { toast } from '@operon-core/shadcn-ui';

import { defineStore } from 'pinia';

import {
  getNotificationPermission,
  requestNotificationPermission,
  sendDesktopNotification,
} from '#/adapter/desktop/notification';
import { localGatewayFetch } from '#/kernel/local-gateway-fetch';
import { getNotificationPlatform } from '#/utils/platform';

const MAX_STORED_NOTIFICATIONS = 100;

function createNotificationsClient() {
  return createKernelGatewayClient({
    gatewayPort: 8765,
    localGatewayFetch: (endpoint, options) =>
      localGatewayFetch(endpoint, { ...options, silent: true }),
  }).system.notifications;
}

function generateNotificationId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `notif-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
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

function fromStoredNotification(item: StoredNotification): NotificationItem {
  return {
    avatar: item.avatar ?? '',
    date: item.date ?? '',
    id: item.id,
    isRead: Boolean(item.isRead),
    link: item.link ?? undefined,
    message: item.message ?? '',
    query:
      item.query && typeof item.query === 'object'
        ? (item.query as Record<string, any>)
        : undefined,
    severity:
      item.severity === 'error' ||
      item.severity === 'success' ||
      item.severity === 'warning'
        ? item.severity
        : 'info',
    state:
      item.state && typeof item.state === 'object'
        ? (item.state as Record<string, any>)
        : undefined,
    title: item.title,
  };
}

function toStoredNotification(item: NotificationItem): StoredNotification {
  return {
    avatar: item.avatar ?? '',
    date: item.date ?? '',
    id: String(item.id),
    isRead: Boolean(item.isRead),
    link: item.link ?? null,
    message: item.message ?? '',
    query: item.query ?? null,
    severity: item.severity ?? 'info',
    state: item.state ?? null,
    title: item.title,
  };
}

function dispatchToast(
  severity: NotificationSeverity,
  title: string,
  body?: string,
): void {
  const options = body ? { description: body } : undefined;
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

export const useNotificationStore = defineStore('shell-notification', () => {
  const items = ref<NotificationItem[]>([]);
  const doNotDisturb = ref<boolean>(false);
  let mutatedBeforeHydrate = false;

  const unreadCount = computed(
    () => items.value.filter((item) => !item.isRead).length,
  );
  const hasUnread = computed(() => unreadCount.value > 0);
  const platform = computed(() => getNotificationPlatform());

  async function refresh(): Promise<void> {
    try {
      const res = await createNotificationsClient().list();
      if (!mutatedBeforeHydrate && Array.isArray(res?.items)) {
        items.value = res.items
          .slice(0, MAX_STORED_NOTIFICATIONS)
          .map((item) => fromStoredNotification(item));
      }
      if (!mutatedBeforeHydrate && typeof res?.doNotDisturb === 'boolean') {
        doNotDisturb.value = res.doNotDisturb;
      }
    } catch {
      // Gateway might be unreachable during test/boot before startup.
    }
  }

  void refresh();

  async function push(
    payload: NotificationPayload,
  ): Promise<NotificationItem | null> {
    const channels = payload.channels ?? ['in-app', 'toast'];
    const severity: NotificationSeverity = payload.severity ?? 'info';
    let created: NotificationItem | null = null;

    const id = payload.id ?? generateNotificationId();
    const alreadyUnread = Boolean(
      payload.id &&
      items.value.some((existing) => existing.id === id && !existing.isRead),
    );

    if (channels.includes('in-app')) {
      mutatedBeforeHydrate = true;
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
      ].slice(0, MAX_STORED_NOTIFICATIONS);
      void createNotificationsClient()
        .upsert(toStoredNotification(created))
        .catch(() => {});
    }

    if (channels.includes('toast') && !doNotDisturb.value && !alreadyUnread) {
      dispatchToast(severity, payload.title, payload.body);
    }

    if (channels.includes('native') && !doNotDisturb.value) {
      await sendDesktopNotification({
        badge: payload.badge,
        body: payload.body,
        icon: payload.icon,
        link: payload.link,
        silent: payload.silent,
        tag: payload.tag,
        title: payload.title,
      });
    }

    return created;
  }

  function markRead(id: number | string) {
    const target = items.value.find((item) => item.id === id);
    if (target && !target.isRead) {
      mutatedBeforeHydrate = true;
      target.isRead = true;
      void createNotificationsClient()
        .markRead({ all: false, ids: [String(id)] })
        .catch(() => {});
    }
  }

  function markManyRead(ids: Array<number | string>) {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const updatedIds: string[] = [];
    for (const item of items.value) {
      if (idSet.has(item.id) && !item.isRead) {
        item.isRead = true;
        updatedIds.push(String(item.id));
      }
    }
    if (updatedIds.length > 0) {
      mutatedBeforeHydrate = true;
      void createNotificationsClient()
        .markRead({ all: false, ids: updatedIds })
        .catch(() => {});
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
    if (changed) {
      mutatedBeforeHydrate = true;
      void createNotificationsClient()
        .markRead({ all: true, ids: [] })
        .catch(() => {});
    }
  }

  function remove(id: number | string) {
    const next = items.value.filter((item) => item.id !== id);
    if (next.length !== items.value.length) {
      mutatedBeforeHydrate = true;
      items.value = next;
      void createNotificationsClient()
        .batchDelete([String(id)])
        .catch(() => {});
    }
  }

  function removeMany(ids: Array<number | string>) {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const next = items.value.filter((item) => !idSet.has(item.id));
    if (next.length !== items.value.length) {
      mutatedBeforeHydrate = true;
      items.value = next;
      void createNotificationsClient()
        .batchDelete(ids.map(String))
        .catch(() => {});
    }
  }

  function clear() {
    if (items.value.length > 0) {
      mutatedBeforeHydrate = true;
      items.value = [];
      void createNotificationsClient()
        .clear()
        .catch(() => {});
    }
  }

  function getPermission(): Promise<NotificationPermissionState> {
    return getNotificationPermission();
  }

  function requestPermission(): Promise<NotificationPermissionState> {
    return requestNotificationPermission();
  }

  function setDoNotDisturb(value: boolean) {
    mutatedBeforeHydrate = true;
    doNotDisturb.value = value;
    void createNotificationsClient()
      .setDnd(value)
      .catch(() => {});
  }

  function $reset() {
    mutatedBeforeHydrate = true;
    items.value = [];
    void createNotificationsClient()
      .clear()
      .catch(() => {});
  }

  return {
    $reset,
    clear,
    doNotDisturb,
    getPermission,
    hasUnread,
    items,
    markAllRead,
    markManyRead,
    markRead,
    platform,
    push,
    refresh,
    remove,
    removeMany,
    requestPermission,
    setDoNotDisturb,
    unreadCount,
  };
});

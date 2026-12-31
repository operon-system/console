<script lang="ts" setup>
import type { NotificationItem } from '@operon/layouts';

import { useRouter } from 'vue-router';

import { useIsStandalone } from '@operon/kernel';
import { Notification } from '@operon/layouts';

import { useBrowserNotificationStore } from '../stores/notification';

defineOptions({ name: 'BrowserNotificationBell' });

const isStandalone = useIsStandalone();
const router = useRouter();
const notificationStore = useBrowserNotificationStore();

function handleClick(item: NotificationItem) {
  notificationStore.markRead(item.id);
  if (item.state?.action === 'gateway-connect') {
    notificationStore.openGatewayDialog();
    return;
  }
  if (item.link?.startsWith('/')) {
    const path =
      isStandalone && item.link === '/browsers' ? '/index' : item.link;
    void router.push({
      path,
      query: item.query,
    });
  }
}
</script>

<template>
  <Notification
    v-if="isStandalone"
    :do-not-disturb="notificationStore.doNotDisturb"
    :dot="notificationStore.hasUnread"
    :notifications="notificationStore.items"
    data-testid="browser-notification-bell"
    @clear="notificationStore.clear()"
    @make-all="notificationStore.markAllRead()"
    @on-click="handleClick"
    @read="(item) => notificationStore.markRead(item.id)"
    @remove="(item) => notificationStore.remove(item.id)"
    @update:do-not-disturb="notificationStore.setDoNotDisturb($event)"
  />
</template>

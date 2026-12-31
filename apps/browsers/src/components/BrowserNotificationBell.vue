<script lang="ts" setup>
import type { NotificationItem } from '@operon/layouts';

import { inject } from 'vue';
import { useRouter } from 'vue-router';

import { Notification } from '@operon/layouts';

import { browsersManifest } from '../manifest';
import {
  BROWSER_STANDALONE_KEY,
  useBrowserNotificationStore,
} from '../stores/notification';

defineOptions({ name: 'BrowserNotificationBell' });

const isStandalone = inject(BROWSER_STANDALONE_KEY, false);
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
      isStandalone && item.link === '/browsers'
        ? `/${browsersManifest.defaultPath}`
        : item.link;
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

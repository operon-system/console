<script lang="ts" setup>
import type { NotificationItem } from '@operon/layouts';

import { inject } from 'vue';
import { useRouter } from 'vue-router';

import { Notification } from '@operon/layouts';

import { useQuizNotificationStore } from '../stores/notification';
import { QUIZ_STANDALONE_KEY } from '../utils/onboarding';

defineOptions({ name: 'QuizNotificationBell' });

const isStandalone = inject(QUIZ_STANDALONE_KEY, false);
const router = useRouter();
const notificationStore = useQuizNotificationStore();

function handleClick(item: NotificationItem) {
  notificationStore.markRead(item.id);
  if (item.state?.action === 'voice-guide') {
    notificationStore.openVoiceGuide();
    return;
  }
  if (item.link?.startsWith('/')) {
    void router.push({
      path: item.link,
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
    data-testid="quiz-notification-bell"
    @clear="notificationStore.clear()"
    @make-all="notificationStore.markAllRead()"
    @on-click="handleClick"
    @read="(item) => notificationStore.markRead(item.id)"
    @remove="(item) => notificationStore.remove(item.id)"
    @update:do-not-disturb="notificationStore.setDoNotDisturb($event)"
  />
</template>

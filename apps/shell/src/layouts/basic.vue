<script lang="ts" setup>
import type { NotificationItem } from '@operon/layouts';

import { computed, onMounted, onUnmounted, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useWatermark } from '@operon/hooks';
import { BookOpenText, SvgGithubIcon } from '@operon/icons';
import { useGatewayHeartbeat } from '@operon/kernel';
import {
  BasicLayout,
  LockScreen,
  Notification,
  UserDropdown,
} from '@operon/layouts';
import { preferences, usePreferences } from '@operon/preferences';
import { useUserStore } from '@operon/stores';
import { openWindow } from '@operon/utils';

import BackgroundTasksSheet from '#/components/common/background-tasks-sheet.vue';
import GatewayAuthDialog from '#/components/common/gateway-auth-dialog.vue';
import GatewayStatusPill from '#/components/common/gateway-status-pill.vue';
import ShellToolDialogs from '#/components/common/shell-tool-dialogs.vue';
import WorkspaceSelector from '#/components/common/workspace-selector.vue';
import { $t } from '#/locales';
import { useAuthStore, useNotificationStore, useWorkspaceStore } from '#/store';

const router = useRouter();
const userStore = useUserStore();
const authStore = useAuthStore();
const notificationStore = useNotificationStore();
const workspaceStore = useWorkspaceStore();
const gateway = useGatewayHeartbeat({ autoStart: false });
const { destroyWatermark, updateWatermark } = useWatermark();
const { isDark } = usePreferences();

const notifications = computed(() => notificationStore.items);
const showDot = computed(() => notificationStore.hasUnread);

onMounted(() => {
  workspaceStore.bindGatewaySync();
  void workspaceStore.fetchWorkspaces(gateway.isHealthy.value);
});

watch(
  () => gateway.isHealthy.value,
  (healthy) => {
    if (healthy) {
      void workspaceStore.fetchWorkspaces(true);
    }
  },
);

onUnmounted(() => {
  workspaceStore.unbindGatewaySync();
});

const menus = computed(() => [
  {
    handler: () => {
      router.push({ name: 'Profile' });
    },
    icon: 'lucide:user',
    text: $t('page.auth.profile'),
  },
  {
    handler: () => {
      router.push({ name: 'Welcome' });
    },
    icon: 'lucide:sparkles',
    text: $t('page.welcome.title'),
  },
  {
    handler: () => {
      openWindow('https://github.com/operon-system/operon#readme', {
        target: '_blank',
      });
    },
    icon: BookOpenText,
    text: $t('common.documentation'),
  },
  {
    handler: () => {
      openWindow('https://github.com/operon-system/operon', {
        target: '_blank',
      });
    },
    icon: SvgGithubIcon,
    text: 'GitHub',
  },
]);

const avatar = computed(() => {
  return userStore.userInfo?.avatar ?? preferences.app.defaultAvatar;
});

async function handleLogout() {
  await authStore.logout(false);
}

function handleNoticeClear() {
  notificationStore.clear();
}

function markRead(id: number | string) {
  notificationStore.markRead(id);
}

function remove(id: number | string) {
  notificationStore.remove(id);
}

function handleMakeAll() {
  notificationStore.markAllRead();
}

const handleClick = (item: NotificationItem) => {
  if (item.id) {
    markRead(item.id);
  }
  if (item.link) {
    navigateTo(item.link, item.query, item.state);
  }
};

function navigateTo(
  link: string,
  query?: Record<string, any>,
  state?: Record<string, any>,
) {
  if (link.startsWith('http://') || link.startsWith('https://')) {
    // External link: open in new tab
    openWindow(link);
  } else {
    // Internal route: support query params and navigation state
    router.push({
      path: link,
      query: query || {},
      state,
    });
  }
}

watch(
  () => ({
    enable: preferences.app.watermark,
    content: preferences.app.watermarkContent,
    isDark: isDark.value,
  }),
  async ({ enable, content, isDark: isDarkValue }) => {
    if (enable) {
      const watermarkColor = isDarkValue
        ? 'rgba(255, 255, 255, 0.12)'
        : 'rgba(0, 0, 0, 0.12)';

      await updateWatermark({
        advancedStyle: {
          colorStops: [
            {
              color: watermarkColor,
              offset: 0,
            },
            {
              color: watermarkColor,
              offset: 1,
            },
          ],
          type: 'linear',
        },
        content:
          content ||
          `${userStore.userInfo?.username} - ${userStore.userInfo?.realName}`,
      });
    } else {
      destroyWatermark();
    }
  },
  {
    immediate: true,
  },
);
</script>

<template>
  <BasicLayout
    :avatar="avatar"
    :text="userStore.userInfo?.realName"
    @clear-preferences-and-logout="handleLogout"
    @logout="handleLogout"
  >
    <template #workspace-selector="{ collapsed }">
      <WorkspaceSelector :collapsed="Boolean(collapsed)" />
    </template>
    <template #user-dropdown>
      <UserDropdown
        :avatar="avatar"
        :avatar-dot="true"
        :menus
        :show-label="true"
        :text="
          userStore.userInfo?.realName ||
          $t('authentication.localOperator') ||
          'Local Operator'
        "
        :description="userStore.userInfo?.username || 'operator'"
        :show-logout="false"
        @clear-preferences-and-logout="handleLogout"
        @logout="handleLogout"
      />
    </template>
    <template #gateway-status>
      <GatewayStatusPill />
    </template>
    <template #notification>
      <Notification
        :dot="showDot"
        :do-not-disturb="notificationStore.doNotDisturb"
        :notifications="notifications"
        :show-view-all="true"
        @clear="handleNoticeClear"
        @read="(item) => item.id && markRead(item.id)"
        @remove="(item) => item.id && remove(item.id)"
        @update:do-not-disturb="notificationStore.setDoNotDisturb($event)"
        @make-all="handleMakeAll"
        @on-click="handleClick"
        @view-all="router.push('/notifications')"
      />
    </template>
    <template #extra>
      <ShellToolDialogs />
      <BackgroundTasksSheet />
      <GatewayAuthDialog />
    </template>
    <template #lock-screen>
      <LockScreen :avatar @to-login="handleLogout" />
    </template>
  </BasicLayout>
</template>

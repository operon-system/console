<script setup lang="ts">
import type { NotificationItem } from '@operon/layouts';
import type { MenuRecordRaw } from '@operon/types';

import { computed } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';

import { ELEMENT_ID_LAYOUT_SCROLL } from '@operon/constants';
import {
  CheckUpdates,
  GlobalSearch,
  LockScreen,
  Notification,
  Preferences,
} from '@operon/layouts';
import { preferences, usePreferences } from '@operon/preferences';
import { useAccessStore, useUserStore } from '@operon/stores';
import { cloneDeep, isHttpUrl, mapTree, openWindow } from '@operon/utils';

import { Menu } from '@operon-core/menu-ui';
import {
  Button,
  OperonBackTop,
  OperonLogo,
  Spinner,
} from '@operon-core/shadcn-ui';
import {
  EditorAreaPart,
  provideWorkbenchService,
  SidebarPart,
  StatusBarPart,
  TitleBarPart,
  WorkbenchShell,
} from '@operon-core/vscode-layout';

import { Bell } from '@lucide/vue';

import { isTauriEnvironment } from '#/adapter/desktop';
import BackgroundTasksSheet from '#/components/common/background-tasks-sheet.vue';
import DaemonAuthDialog from '#/components/common/daemon-auth-dialog.vue';
import ShellToolDialogs from '#/components/common/shell-tool-dialogs.vue';
import WorkspaceSelector from '#/components/common/workspace-selector.vue';
import { useAppUpdater } from '#/composables/use-app-updater';
import WindowControls from '#/layouts/widgets/window-controls.vue';
import { $t } from '#/locales';
import { useAuthStore, useNotificationStore } from '#/store';

import CommandCenter from './command-center.vue';
import TitlebarMenubar from './titlebar-menubar.vue';
import { useShellStatusItems } from './use-shell-status-items';
import WorkbenchUserMenu from './workbench-user-menu.vue';

defineOptions({ name: 'VscodeWorkbenchLayout' });

const route = useRoute();
const router = useRouter();
const accessStore = useAccessStore();
const userStore = useUserStore();
const authStore = useAuthStore();
const notificationStore = useNotificationStore();
const { isDark, isMobile } = usePreferences();
const { installUpdate, isUpdating, updateAvailable } = useAppUpdater();

const isDesktop = isTauriEnvironment();
const layoutScrollTarget = `#${ELEMENT_ID_LAYOUT_SCROLL}`;

const workbench = provideWorkbenchService({
  commandCenterVisible: true,
  hasSidebar: true,
  initialSidebarMode: 'expanded',
  initialSidebarWidth: 240,
  isDesktop: () => isDesktop,
  isMobile: () => isMobile.value,
  titlebarVisible: true,
});

useShellStatusItems();

const translatedMenus = computed<MenuRecordRaw[]>(() =>
  mapTree(accessStore.accessMenus, (item) => ({
    ...cloneDeep(item),
    name: $t(item.name),
  })),
);

const activeMenuPath = computed(
  () => (route.meta?.activePath as string) ?? route.path,
);

const menuTheme = computed(() => (isDark.value ? 'dark' : 'light'));
const avatar = computed(
  () => userStore.userInfo?.avatar ?? preferences.app.defaultAvatar,
);
const notifications = computed(() => notificationStore.items);
const showDot = computed(() => notificationStore.hasUnread);

const updateButtonLabel = computed(() =>
  isUpdating.value
    ? $t('page.app.restarting_update')
    : $t('page.app.restart_to_update'),
);

async function handleMenuSelect(path: string) {
  if (isHttpUrl(path)) {
    openWindow(path, { target: '_blank' });
    return;
  }
  const matched = router.getRoutes().find((r) => r.path === path);
  const externalLink = matched?.meta?.link;
  if (typeof externalLink === 'string' && externalLink) {
    openWindow(externalLink, { target: '_blank' });
    return;
  }
  await router.push({ path });
}

async function handleLogout() {
  await authStore.logout(false);
}

function handleNoticeClick(item: NotificationItem) {
  if (!item.link) return;
  if (item.link.startsWith('http://') || item.link.startsWith('https://')) {
    openWindow(item.link);
    return;
  }
  void router.push({
    path: item.link,
    query: item.query || {},
    state: item.state,
  });
}

async function handleInstallUpdate() {
  if (isUpdating.value) return;
  await installUpdate();
}

function handleOpenPreferences() {
  window.dispatchEvent(new CustomEvent('open-preferences'));
}
</script>

<template>
  <WorkbenchShell
    :is-desktop="isDesktop"
    :is-mobile="isMobile"
    :sidebar-toggle-label="$t('preferences.sidebar.visible')"
  >
    <template #titlebar>
      <TitleBarPart
        :customize-layout-label="$t('preferences.settingsTitle')"
        :sidebar-rail-label="$t('preferences.sidebar.collapsed')"
        :sidebar-toggle-label="$t('preferences.sidebar.visible')"
        :status-bar-toggle-label="$t('preferences.footer.visible')"
        @customize-layout="handleOpenPreferences"
      >
        <template #left>
          <OperonLogo
            :collapsed="true"
            :logo-size="20"
            :show-text="false"
            :theme="menuTheme"
            class="px-1"
            text="Operon"
            @click.prevent="router.push('/')"
          />
          <TitlebarMenubar />
        </template>

        <template
          v-if="workbench.contextKeys.value.commandCenterVisible"
          #center
        >
          <CommandCenter />
        </template>

        <template #right>
          <Button
            v-if="updateAvailable"
            type="button"
            variant="outline"
            size="xs"
            :disabled="isUpdating"
            :title="
              $t('page.app.update_available_title', {
                version: updateAvailable.version,
              })
            "
            class="border-primary/40 bg-primary/10 text-primary hover:bg-primary/20"
            @click="handleInstallUpdate"
          >
            <Spinner v-if="isUpdating" data-icon="inline-start" />
            <span>{{ updateButtonLabel }}</span>
          </Button>

          <Notification
            :dot="showDot"
            :notifications="notifications"
            @clear="notificationStore.clear()"
            @make-all="notificationStore.markAllRead()"
            @on-click="handleNoticeClick"
            @read="(item) => item.id && notificationStore.markRead(item.id)"
            @remove="(item) => item.id && notificationStore.remove(item.id)"
          >
            <template #trigger>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                class="relative"
                :title="$t('ui.widgets.notifications')"
                :aria-label="$t('ui.widgets.notifications')"
              >
                <Bell />
                <span
                  v-if="showDot"
                  class="absolute top-1 right-1 size-1.5 rounded-full bg-primary"
                  aria-hidden="true"
                ></span>
              </Button>
            </template>
          </Notification>
        </template>

        <template v-if="isDesktop" #window-controls>
          <WindowControls />
        </template>
      </TitleBarPart>
    </template>

    <template #sidebar>
      <SidebarPart>
        <template #header="{ collapsed }">
          <div class="flex w-full items-center justify-center">
            <WorkspaceSelector :collapsed="collapsed" />
          </div>
        </template>

        <template #default="{ collapsed }">
          <Menu
            :accordion="preferences.navigation.accordion"
            :collapse="collapsed"
            :default-active="activeMenuPath"
            :menus="translatedMenus"
            :rounded="preferences.navigation.styleType === 'rounded'"
            :show-icon="preferences.sidebar.showIcon"
            :theme="menuTheme"
            mode="vertical"
            scroll-to-active
            @select="handleMenuSelect"
          />
        </template>

        <template #footer="{ collapsed }">
          <WorkbenchUserMenu :collapsed="collapsed" @logout="handleLogout" />
        </template>
      </SidebarPart>
    </template>

    <template #editor>
      <EditorAreaPart>
        <RouterView />
      </EditorAreaPart>
    </template>

    <template #statusbar>
      <StatusBarPart />
    </template>

    <template #extra>
      <ShellToolDialogs />
      <BackgroundTasksSheet />
      <DaemonAuthDialog />

      <CheckUpdates
        v-if="preferences.app.enableCheckUpdates"
        :check-updates-interval="preferences.app.checkUpdatesInterval"
      />

      <Transition v-if="preferences.widget.lockScreen" name="slide-up">
        <LockScreen
          v-if="accessStore.isLockScreen"
          :avatar="avatar"
          @to-login="handleLogout"
        />
      </Transition>

      <GlobalSearch
        v-if="preferences.widget.globalSearch"
        :menus="accessStore.accessMenus"
        :show-button="false"
      />

      <Preferences
        v-if="preferences.app.enablePreferences"
        :show-button="false"
        @clear-preferences-and-logout="handleLogout"
      />

      <OperonBackTop :target="layoutScrollTarget" />
    </template>
  </WorkbenchShell>
</template>

<script setup lang="ts">
import type { NotificationItem } from '@operon/layouts';
import type { MenuRecordRaw } from '@operon/types';

import {
  computed,
  defineAsyncComponent,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';

import { ELEMENT_ID_LAYOUT_SCROLL } from '@operon/constants';
import {
  registerSecondarySidebarHost,
  useGatewayHeartbeat,
} from '@operon/kernel';
import {
  CheckUpdates,
  GlobalSearch,
  LockScreen,
  Notification,
} from '@operon/layouts';
import { preferences, usePreferences } from '@operon/preferences';
import { useAccessStore, useUserStore } from '@operon/stores';
import { isHttpUrl, mapTree, openWindow } from '@operon/utils';

import { Menu } from '@operon-core/menu-ui';
import { Button, OperonBackTop, Spinner } from '@operon-core/shadcn-ui';
import {
  AuxiliaryBarPart,
  EditorAreaPart,
  PanelPart,
  provideWorkbenchService,
  SidebarPart,
  StatusBarPart,
  TitleBarPart,
  WorkbenchShell,
} from '@operon-core/vscode-layout';

import { Bell, BellOff } from '@lucide/vue';

import { isTauriEnvironment } from '#/adapter/desktop';
import BackgroundTasksSheet from '#/components/common/background-tasks-sheet.vue';
import GatewayAuthDialog from '#/components/common/gateway-auth-dialog.vue';
import ShellToolDialogs from '#/components/common/shell-tool-dialogs.vue';
import { useAppUpdater } from '#/composables/use-app-updater';
import WindowControls from '#/layouts/widgets/window-controls.vue';
import { $t } from '#/locales';
import { useAuthStore, useNotificationStore, useWorkspaceStore } from '#/store';

import AuxiliaryActivityPanel from './auxiliary-activity-panel.vue';
import CommandCenter from './command-center.vue';
import TitlebarLogoMenu from './titlebar-logo-menu.vue';
import TitlebarMenubar from './titlebar-menubar.vue';
import { useShellStatusItems } from './use-shell-status-items';
import WorkbenchSettingsDialog from './workbench-settings-dialog.vue';

defineOptions({ name: 'VscodeWorkbenchLayout' });

const WorkbenchPanel = defineAsyncComponent(
  () => import('#/components/common/workbench-panel.vue'),
);

const KEEP_ALIVE_VIEWS = [
  'BrowsersView',
  'TasksOverviewView',
  'ActionsRunsView',
  'NotificationsView',
];

const route = useRoute();
const router = useRouter();
const accessStore = useAccessStore();
const userStore = useUserStore();
const authStore = useAuthStore();
const notificationStore = useNotificationStore();
const workspaceStore = useWorkspaceStore();
const gateway = useGatewayHeartbeat({ autoStart: false });
const { isDark, isMobile } = usePreferences();
const { installUpdate, isUpdating, updateAvailable } = useAppUpdater();

const isDesktop = isTauriEnvironment();
const layoutScrollTarget = `#${ELEMENT_ID_LAYOUT_SCROLL}`;
const panelHasOpened = ref(false);

const workbench = provideWorkbenchService({
  commandCenterVisible: true,
  hasAuxiliary: true,
  hasSidebar: true,
  initialAuxiliaryVisible: false,
  initialSidebarMode: 'expanded',
  initialSidebarWidth: 240,
  isDesktop: () => isDesktop,
  isMobile: () => isMobile.value,
  titlebarVisible: true,
});

const unregisterSecondarySidebar = registerSecondarySidebarHost({
  close: () => {
    workbench.auxiliaryOpen.value = false;
    workbench.mobileAuxiliaryOpen.value = false;
  },
  isOpen: () => workbench.contextKeys.value.auxiliaryVisible,
  open: () => {
    if (isMobile.value) {
      workbench.mobileAuxiliaryOpen.value = true;
      return;
    }
    workbench.auxiliaryOpen.value = true;
  },
  toggle: () => {
    workbench.toggleAuxiliary();
  },
});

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
  unregisterSecondarySidebar();
  workspaceStore.unbindGatewaySync();
});

useShellStatusItems();

const translatedMenus = computed<MenuRecordRaw[]>(() =>
  mapTree(accessStore.accessMenus, (item) => ({
    ...item,
    name: $t(item.name),
  })),
);

watch(
  () => workbench.contextKeys.value.panelVisible,
  (visible) => {
    if (visible) {
      panelHasOpened.value = true;
    }
  },
  { immediate: true },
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
  if (item.id) {
    notificationStore.markRead(item.id);
  }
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
</script>

<template>
  <WorkbenchShell
    :is-desktop="isDesktop"
    :is-mobile="isMobile"
    :zen-exit-action-label="$t('page.app.zen_exit_action')"
    :zen-exit-armed-hint="$t('page.app.zen_exit_armed')"
    :zen-exit-hint="$t('page.app.zen_exit_hint')"
  >
    <template #titlebar>
      <TitleBarPart
        :auxiliary-toggle-label="$t('page.app.toggle_sidebar_right')"
        :panel-toggle-label="$t('page.app.toggle_panel')"
        :sidebar-toggle-label="$t('page.app.toggle_sidebar_left')"
      >
        <template #left-brand>
          <TitlebarLogoMenu :theme="menuTheme" />
        </template>

        <template #left>
          <TitlebarMenubar />
        </template>

        <template
          v-if="workbench.contextKeys.value.commandCenterVisible"
          #center
        >
          <CommandCenter />
        </template>

        <template v-if="updateAvailable" #right>
          <Button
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
        </template>

        <template v-if="isDesktop" #window-controls>
          <WindowControls />
        </template>
      </TitleBarPart>
    </template>

    <template #sidebar>
      <SidebarPart>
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
          <WorkbenchSettingsDialog
            :collapsed="collapsed"
            @logout="handleLogout"
          />
        </template>
      </SidebarPart>
    </template>

    <template #editor>
      <EditorAreaPart>
        <RouterView v-slot="{ Component, route: viewRoute }">
          <KeepAlive :include="KEEP_ALIVE_VIEWS" :max="4">
            <component :is="Component" :key="viewRoute.path" />
          </KeepAlive>
        </RouterView>
      </EditorAreaPart>
    </template>

    <template #panel>
      <PanelPart>
        <WorkbenchPanel v-if="panelHasOpened" />
      </PanelPart>
    </template>

    <template #auxiliary>
      <AuxiliaryBarPart>
        <AuxiliaryActivityPanel />
      </AuxiliaryBarPart>
    </template>

    <template #statusbar>
      <StatusBarPart>
        <template #right-append>
          <Notification
            side="top"
            :dot="showDot"
            :do-not-disturb="notificationStore.doNotDisturb"
            :notifications="notifications"
            :show-view-all="true"
            @clear="notificationStore.clear()"
            @make-all="notificationStore.markAllRead()"
            @on-click="handleNoticeClick"
            @read="(item) => item.id && notificationStore.markRead(item.id)"
            @remove="(item) => item.id && notificationStore.remove(item.id)"
            @update:do-not-disturb="notificationStore.setDoNotDisturb($event)"
            @view-all="router.push('/notifications')"
          >
            <template #trigger>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                class="relative size-7 text-muted-foreground hover:text-foreground"
                :title="
                  notificationStore.doNotDisturb
                    ? $t('ui.widgets.doNotDisturb')
                    : $t('ui.widgets.notifications')
                "
                :aria-label="$t('ui.widgets.notifications')"
              >
                <BellOff v-if="notificationStore.doNotDisturb" class="size-4" />
                <Bell v-else class="size-4" />
                <span
                  v-if="showDot && !notificationStore.doNotDisturb"
                  class="ring-sidebar absolute top-0.5 right-0.5 size-1.5 rounded-full bg-primary ring-2"
                  aria-hidden="true"
                ></span>
              </Button>
            </template>
          </Notification>
        </template>
      </StatusBarPart>
    </template>

    <template #extra>
      <ShellToolDialogs />
      <BackgroundTasksSheet />
      <GatewayAuthDialog />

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

      <OperonBackTop :target="layoutScrollTarget" />
    </template>
  </WorkbenchShell>
</template>

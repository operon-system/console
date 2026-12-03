<script lang="ts" setup>
import { onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { KERNEL_INJECTION_KEY, useDaemonHeartbeat } from '@operon/kernel';
import { preferences, usePreferences } from '@operon/preferences';
import { useAccessStore } from '@operon/stores';

import { Toaster } from '@operon-core/shadcn-ui';

import {
  initDesktopAuthHandling,
  isTauriEnvironment,
  restoreZoom,
  revealWindow,
} from '#/adapter/desktop';
import { initDesktopUpdaterTrayListener } from '#/adapter/desktop/updater';
import {
  resolveVxeLocale,
  syncOperonVxeLocale,
  syncOperonVxeTheme,
} from '#/adapter/vxe-table';
import { useAppUpdater } from '#/composables/use-app-updater';
import { useGlobalShortcuts } from '#/composables/use-global-shortcuts';
import { createHostKernel } from '#/kernel/host-kernel';
import DesktopShell from '#/layouts/widgets/desktop-shell.vue';
import {
  buildWelcomeLocation,
  markDaemonSeen,
  saveWelcomeRedirect,
  shouldRedirectOfflineVisitor,
} from '#/utils/welcome';

defineOptions({ name: 'App' });

const route = useRoute();
const router = useRouter();
const hostKernel = createHostKernel(router);
provide(KERNEL_INJECTION_KEY, hostKernel);

const { isDark } = usePreferences();
const accessStore = useAccessStore();

watch(
  [isDark, () => preferences.app.locale],
  ([dark, appLocale]) => {
    syncOperonVxeTheme(dark);
    syncOperonVxeLocale(resolveVxeLocale(appLocale));
  },
  { immediate: true },
);
const isDesktop = isTauriEnvironment();
const daemon = useDaemonHeartbeat({ intervalMs: 8000 });

const hasConnectedInSession = ref(false);

useGlobalShortcuts(isDesktop);

watch(
  [daemon.status, () => route.path],
  ([status, currentPath]) => {
    if (status === 'healthy') {
      markDaemonSeen();
      hasConnectedInSession.value = true;
      return;
    }

    if (
      isDesktop ||
      status !== 'offline' ||
      currentPath === '/welcome' ||
      currentPath.startsWith('/auth')
    ) {
      return;
    }

    // First-time, unauthenticated visitor whose local engine is offline -> redirect & cache destination
    if (
      shouldRedirectOfflineVisitor({
        currentPath,
        daemonStatus: status,
        hasConnectedInSession: hasConnectedInSession.value,
        isDesktop,
        isSignedIn: Boolean(accessStore.accessToken),
      })
    ) {
      saveWelcomeRedirect(route.fullPath);
      void router.replace(buildWelcomeLocation(route.fullPath));
    }
  },
  { immediate: true },
);

let isAppUnmounted = false;
let stopDesktopAuth: (() => void) | null = null;
let stopTrayUpdater: (() => void) | null = null;

onMounted(async () => {
  if (isDesktop) {
    await revealWindow();
    const unlistenAuth = await initDesktopAuthHandling();
    const unlistenTrayUpdate = await initDesktopUpdaterTrayListener();
    if (isAppUnmounted) {
      unlistenAuth();
      unlistenTrayUpdate();
      return;
    }
    stopDesktopAuth = unlistenAuth;
    stopTrayUpdater = unlistenTrayUpdate;
    await restoreZoom();

    // Silent background check for updates after window is initialized
    setTimeout(() => {
      useAppUpdater().checkForUpdates(true);
    }, 2500);
  }
});

onBeforeUnmount(() => {
  isAppUnmounted = true;
  stopDesktopAuth?.();
  stopDesktopAuth = null;
  stopTrayUpdater?.();
  stopTrayUpdater = null;
});
</script>

<template>
  <DesktopShell v-if="isDesktop">
    <RouterView />
  </DesktopShell>
  <RouterView v-else />
  <Toaster
    position="top-right"
    :theme="isDark ? 'dark' : 'light'"
    rich-colors
  />
</template>

<script lang="ts" setup>
import { onMounted, provide, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { KERNEL_INJECTION_KEY } from '@operon/kernel';
import { usePreferences } from '@operon/preferences';
import { useAccessStore } from '@operon/stores';

import { toast, Toaster } from '@operon-core/shadcn-ui';

import {
  initDesktopAuthHandling,
  isTauriEnvironment,
  restoreZoom,
  revealWindow,
} from '#/adapter/desktop';
import DaemonConnectionDialog from '#/components/common/daemon-connection-dialog.vue';
import { useAppUpdater } from '#/composables/use-app-updater';
import { useDaemonConnection } from '#/composables/use-daemon-connection';
import { useGlobalShortcuts } from '#/composables/use-global-shortcuts';
import { createHostKernel } from '#/kernel/host-kernel';
import DesktopShell from '#/layouts/widgets/desktop-shell.vue';
import { $t } from '#/locales';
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
const isDesktop = isTauriEnvironment();
const { daemon } = useDaemonConnection();

const hasConnectedInSession = ref(false);
const wasOfflinePrompted = ref(false);
const disconnectPromptDismissed = ref(false);

useGlobalShortcuts(isDesktop);

watch(
  [daemon.status, () => route.path],
  ([status, currentPath]) => {
    if (status === 'healthy') {
      markDaemonSeen();
      if (wasOfflinePrompted.value) {
        toast.success($t('page.daemon.reconnected'));
      }
      hasConnectedInSession.value = true;
      wasOfflinePrompted.value = false;
      daemon.dialogOpen.value = false;
      disconnectPromptDismissed.value = false;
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
      return;
    }

    // Returning / active user whose daemon stopped -> open unified connection UI once
    wasOfflinePrompted.value = true;
    if (!disconnectPromptDismissed.value && !daemon.dialogOpen.value) {
      daemon.dialogOpen.value = true;
    }
  },
  { immediate: true },
);

function handleDismissDialog() {
  daemon.dialogOpen.value = false;
  disconnectPromptDismissed.value = true;
}

function handleOpenSetupPage() {
  daemon.dialogOpen.value = false;
  disconnectPromptDismissed.value = true;
  saveWelcomeRedirect(route.fullPath);
  void router.push(buildWelcomeLocation(route.fullPath));
}

onMounted(async () => {
  if (isDesktop) {
    await revealWindow();
    await initDesktopAuthHandling();
    await restoreZoom();

    // Silent background check for updates after window is initialized
    setTimeout(() => {
      useAppUpdater().checkForUpdates(true);
    }, 2500);
  }
});
</script>

<template>
  <DesktopShell v-if="isDesktop">
    <RouterView />
  </DesktopShell>
  <RouterView v-else />
  <DaemonConnectionDialog
    v-model:open="daemon.dialogOpen.value"
    @dismiss="handleDismissDialog"
    @open-setup="handleOpenSetupPage"
  />
  <Toaster
    position="top-right"
    :theme="isDark ? 'dark' : 'light'"
    rich-colors
  />
</template>

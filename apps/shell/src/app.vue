<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';

import { useGatewayHeartbeat } from '@operon/kernel';
import { preferences, usePreferences } from '@operon/preferences';

import { Toaster } from '@operon-core/shadcn-ui';

import {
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
import { isVscodeLayoutEnabled } from '#/layouts/vscode/flag';
import DesktopShell from '#/layouts/widgets/desktop-shell.vue';
import WindowControls from '#/layouts/widgets/window-controls.vue';

defineOptions({ name: 'App' });

const route = useRoute();

const { isDark } = usePreferences();

watch(
  [isDark, () => preferences.app.locale],
  ([dark, appLocale]) => {
    syncOperonVxeTheme(dark);
    syncOperonVxeLocale(resolveVxeLocale(appLocale));
  },
  { immediate: true },
);
const isDesktop = isTauriEnvironment();
const vscodeLayoutEnabled = isVscodeLayoutEnabled();
const useLegacyDesktopShell = computed(() => isDesktop && !vscodeLayoutEnabled);
const showStandaloneWindowStrip = computed(
  () =>
    isDesktop &&
    vscodeLayoutEnabled &&
    route.matched.some((record) => record.name === 'FallbackNotFound'),
);
useGatewayHeartbeat({ intervalMs: 8000 });

useGlobalShortcuts(isDesktop);

let isAppUnmounted = false;
let stopTrayUpdater: (() => void) | null = null;

onMounted(async () => {
  if (isDesktop) {
    await revealWindow();
    const unlistenTrayUpdate = await initDesktopUpdaterTrayListener();
    if (isAppUnmounted) {
      unlistenTrayUpdate();
      return;
    }
    stopTrayUpdater = unlistenTrayUpdate;
    await restoreZoom();

    // Background update check only runs if user explicitly enabled auto-check updates
    if (preferences.app.enableCheckUpdates) {
      setTimeout(() => {
        useAppUpdater().checkForUpdates(true);
      }, 2500);
    }
  }
});

onBeforeUnmount(() => {
  isAppUnmounted = true;
  stopTrayUpdater?.();
  stopTrayUpdater = null;
});
</script>

<template>
  <DesktopShell v-if="useLegacyDesktopShell">
    <RouterView />
  </DesktopShell>
  <div
    v-else-if="showStandaloneWindowStrip"
    class="flex h-full min-h-0 flex-col overflow-hidden bg-background"
  >
    <header
      data-layout-region="standalone-window-titlebar"
      data-tauri-drag-region
      class="flex h-9 shrink-0 items-center justify-end border-b border-border/60 bg-sidebar px-2 select-none"
    >
      <WindowControls />
    </header>
    <div class="min-h-0 flex-1 overflow-auto">
      <RouterView />
    </div>
  </div>
  <RouterView v-else />
  <Toaster
    position="top-right"
    :theme="isDark ? 'dark' : 'light'"
    rich-colors
  />
</template>

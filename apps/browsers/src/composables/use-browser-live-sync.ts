import type { Ref } from 'vue';

import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { useBrowserDriversStore } from '../stores/browser-drivers';
import { useBrowserEventsStore } from '../stores/browser-events';
import { useBrowsersStore } from '../stores/browsers';
import { useProxiesStore } from '../stores/proxies';

export interface UseBrowserLiveSyncOptions {
  activePanel: Ref<string>;
  isDaemonHealthy: Ref<boolean>;
  onMountActivate?: () => void;
  onReconnectActivate?: () => void;
}

/**
 * Coordinates daemon SSE subscription, visibility-aware running activity polling,
 * and automatic re-hydration when the local daemon transitions back to healthy.
 */
export function useBrowserLiveSync(options: UseBrowserLiveSyncOptions) {
  const store = useBrowsersStore();
  const driversStore = useBrowserDriversStore();
  const proxiesStore = useProxiesStore();
  const eventsStore = useBrowserEventsStore();

  const isDocumentVisible = ref(
    typeof document === 'undefined'
      ? true
      : document.visibilityState !== 'hidden',
  );

  let activityPollTimer: null | ReturnType<typeof setInterval> = null;

  function handleVisibilityChange() {
    isDocumentVisible.value = document.visibilityState !== 'hidden';
  }

  function clearActivityPoll() {
    if (activityPollTimer) {
      clearInterval(activityPollTimer);
      activityPollTimer = null;
    }
  }

  function syncActivityPolling() {
    clearActivityPoll();
    if (
      options.activePanel.value === 'profiles' &&
      options.isDaemonHealthy.value &&
      store.stats.running > 0 &&
      isDocumentVisible.value
    ) {
      const intervalMs = eventsStore.sseStatus === 'open' ? 15_000 : 4000;
      activityPollTimer = setInterval(() => {
        void store.fetchBrowsers(true).catch(() => {});
      }, intervalMs);
    }
  }

  watch(
    [
      options.activePanel,
      () => options.isDaemonHealthy.value,
      () => store.stats.running > 0,
      isDocumentVisible,
      () => eventsStore.sseStatus,
    ],
    syncActivityPolling,
    { immediate: true },
  );

  watch(
    () => options.isDaemonHealthy.value,
    (healthy, wasHealthy) => {
      if (healthy && wasHealthy === false) {
        eventsStore.subscribeEvents();
        void store.fetchBrowsers().catch(() => {});
        void driversStore.fetchDrivers().catch(() => {});
        void proxiesStore.fetchProxies().catch(() => {});
        options.onReconnectActivate?.();
      }
    },
  );

  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    eventsStore.subscribeEvents();
    void store.fetchBrowsers(store.hasResolved).catch(() => {});
    void driversStore.fetchDrivers().catch(() => {});
    void proxiesStore.fetchProxies().catch(() => {});
    options.onMountActivate?.();
  });

  onBeforeUnmount(() => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    clearActivityPoll();
    store.clearPendingRefresh();
    eventsStore.unsubscribeEvents();
  });
}

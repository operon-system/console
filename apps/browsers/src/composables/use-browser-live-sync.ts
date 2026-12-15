import type { Ref } from 'vue';

import {
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch,
} from 'vue';

import { useBrowserDriversStore } from '../stores/browser-drivers';
import { useBrowserEventsStore } from '../stores/browser-events';
import { useBrowsersStore } from '../stores/browsers';
import { useProxiesStore } from '../stores/proxies';

export interface UseBrowserLiveSyncOptions {
  activePanel: Ref<string>;
  isGatewayHealthy: Ref<boolean>;
  onMountActivate?: () => void;
  onReconnectActivate?: () => void;
}

/**
 * Coordinates gateway SSE subscription, visibility-aware running activity polling,
 * and automatic re-hydration when the local gateway transitions back to healthy.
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
  const isViewActive = ref(true);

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
      isViewActive.value &&
      options.activePanel.value === 'profiles' &&
      options.isGatewayHealthy.value &&
      store.stats.running > 0 &&
      isDocumentVisible.value
    ) {
      const intervalMs = eventsStore.sseStatus === 'open' ? 30_000 : 5000;
      activityPollTimer = setInterval(() => {
        void store.fetchBrowsers(true).catch(() => {});
      }, intervalMs);
    }
  }

  watch(
    [
      isViewActive,
      options.activePanel,
      () => options.isGatewayHealthy.value,
      () => store.stats.running > 0,
      isDocumentVisible,
      () => eventsStore.sseStatus,
    ],
    syncActivityPolling,
    { immediate: true },
  );

  watch(
    () => options.isGatewayHealthy.value,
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

  onActivated(() => {
    isViewActive.value = true;
    eventsStore.subscribeEvents();
  });

  onDeactivated(() => {
    isViewActive.value = false;
    clearActivityPoll();
    store.clearPendingRefresh();
    eventsStore.unsubscribeEvents();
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

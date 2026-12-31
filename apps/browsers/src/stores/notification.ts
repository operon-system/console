import { ref } from 'vue';

import { createLocalNotificationInbox } from '@operon/layouts';

import { defineStore } from 'pinia';

export const GATEWAY_STATUS_NOTIFICATION_ID = 'browser-gateway-status';

const STORAGE_KEY = 'operon-browser-notifications-v1';

export type GatewayDialogTab = 'nodes' | 'setup';

export const useBrowserNotificationStore = defineStore(
  'browser-notifications',
  () => {
    const inbox = createLocalNotificationInbox({ storageKey: STORAGE_KEY });
    const gatewayDialogOpen = ref<boolean>(false);
    const gatewayDialogTab = ref<GatewayDialogTab>('setup');

    function openGatewayDialog(tab: GatewayDialogTab = 'setup') {
      gatewayDialogTab.value = tab;
      gatewayDialogOpen.value = true;
    }

    return {
      ...inbox,
      gatewayDialogOpen,
      gatewayDialogTab,
      openGatewayDialog,
    };
  },
);

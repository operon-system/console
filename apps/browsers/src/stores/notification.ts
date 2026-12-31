import { ref } from 'vue';

import { createLocalNotificationInbox } from '@operon/layouts';

import { defineStore } from 'pinia';

export const GATEWAY_STATUS_NOTIFICATION_ID = 'browser-gateway-status';

const STORAGE_KEY = 'operon-browser-notifications-v1';

export const useBrowserNotificationStore = defineStore(
  'browser-notifications',
  () => {
    const inbox = createLocalNotificationInbox({ storageKey: STORAGE_KEY });
    const gatewayDialogOpen = ref<boolean>(false);

    function openGatewayDialog() {
      gatewayDialogOpen.value = true;
    }

    return {
      ...inbox,
      gatewayDialogOpen,
      openGatewayDialog,
    };
  },
);

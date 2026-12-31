<script lang="ts" setup>
import type {
  GatewayAuthDialogLabels,
  GatewayConnectBannerLabels,
} from '@operon/common-ui';

import { computed, watch } from 'vue';
import { RouterView } from 'vue-router';

import { GatewayAuthDialog } from '@operon/common-ui';
import {
  gatewayAuthRequired,
  getActiveGatewayNode,
  getGatewayInstallInfo,
  setGatewayAuthRequired,
  setGatewayNodeToken,
  useGatewayHeartbeat,
} from '@operon/kernel';
import { preferences } from '@operon/preferences';

import { toast, Toaster } from '@operon-core/shadcn-ui';

import { $t } from '../locales';
import {
  GATEWAY_STATUS_NOTIFICATION_ID,
  useBrowserNotificationStore,
} from '../stores/notification';
import GatewayNodesDialog from './GatewayNodesDialog.vue';

defineOptions({ name: 'BrowserStandaloneShell' });

const gateway = useGatewayHeartbeat({ intervalMs: 5000 });
const notificationStore = useBrowserNotificationStore();
const installInfo = getGatewayInstallInfo();
const activeNode = getActiveGatewayNode();

const isWindows = computed(() => installInfo.platform === 'windows');
const isSafari = computed(() => {
  if (typeof navigator === 'undefined') return false;
  return /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
});

const isDark = computed(() => preferences.theme.mode === 'dark');
const toastTheme = computed<'dark' | 'light'>(() =>
  isDark.value ? 'dark' : 'light',
);

const bannerLabels = computed<GatewayConnectBannerLabels>(() => ({
  authDescription: $t('browsers.standalone_auth_desc'),
  authOpenBtn: $t('browsers.standalone_auth_btn'),
  authTitle: $t('browsers.standalone_auth_title'),
  copiedLabel: $t('browsers.standalone_copied'),
  copyCommandBtn: $t('browsers.standalone_copy_cmd'),
  description: $t('browsers.standalone_cli_desc'),
  desktopBtn: $t('browsers.standalone_desktop_btn'),
  nonWindowsHint: $t('browsers.standalone_non_windows_hint'),
  retryBtn: $t('browsers.standalone_retry_btn'),
  safariHint: $t('browsers.standalone_safari_hint'),
  startHint: $t('browsers.standalone_start_hint'),
  title: $t('browsers.standalone_cli_title'),
}));

const authDialogLabels = computed<GatewayAuthDialogLabels>(() => ({
  cancel: $t('browsers.standalone_pair_cancel'),
  commandLabel: $t('browsers.standalone_pair_cmd_label'),
  connect: $t('browsers.standalone_pair_connect'),
  connecting: $t('browsers.standalone_pair_connecting'),
  copy: $t('browsers.standalone_copy_cmd'),
  copyAria: $t('browsers.standalone_copy_cmd'),
  description: $t('browsers.standalone_pair_desc'),
  invalidToken: $t('browsers.standalone_pair_invalid'),
  requestFailed: (status) => $t('browsers.standalone_pair_failed', { status }),
  title: $t('browsers.standalone_pair_title'),
  tokenHint: $t('browsers.standalone_pair_hint'),
  tokenLabel: $t('browsers.standalone_pair_token_label'),
  tokenPlaceholder: $t('browsers.standalone_pair_placeholder'),
  unreachable: $t('browsers.standalone_pair_unreachable'),
}));

watch(
  [
    () => gateway.status.value,
    gatewayAuthRequired,
    () => preferences.app.locale,
  ],
  ([status, authRequired]) => {
    if (status === 'healthy' && !authRequired) {
      notificationStore.remove(GATEWAY_STATUS_NOTIFICATION_ID);
      notificationStore.gatewayDialogOpen = false;
      return;
    }
    if (authRequired) {
      notificationStore.push({
        actionLabel: $t('browsers.empty_auth_cta'),
        body: $t('browsers.empty_auth_desc'),
        channels: ['in-app'],
        id: GATEWAY_STATUS_NOTIFICATION_ID,
        severity: 'warning',
        state: { action: 'gateway-connect' },
        title: $t('browsers.empty_auth_title', { name: activeNode.name }),
      });
      return;
    }
    if (status === 'unreachable') {
      notificationStore.push({
        actionLabel: $t('browsers.empty_disconnected_cta'),
        body: $t('browsers.empty_disconnected_desc'),
        channels: ['in-app'],
        id: GATEWAY_STATUS_NOTIFICATION_ID,
        severity: 'warning',
        state: { action: 'gateway-connect' },
        title: $t('browsers.empty_disconnected_title', {
          name: activeNode.name,
        }),
      });
    }
  },
  { immediate: true },
);

function handlePaired(token: string) {
  setGatewayNodeToken(activeNode.id, token);
  toast.success($t('browsers.standalone_pair_success'));
}
</script>

<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden bg-background">
    <main class="min-h-0 flex-1 overflow-hidden">
      <RouterView />
    </main>

    <GatewayNodesDialog
      v-model:open="notificationStore.gatewayDialogOpen"
      v-model:tab="notificationStore.gatewayDialogTab"
      :auth-required="gatewayAuthRequired"
      :banner-labels="bannerLabels"
      :install-command="installInfo.command"
      :is-checking="gateway.isProbing.value"
      :is-safari="isSafari"
      :is-windows="isWindows"
      :releases-url="installInfo.releasesUrl"
      :status="gateway.status.value"
      @open-pair="
        notificationStore.gatewayDialogOpen = false;
        setGatewayAuthRequired(true);
      "
      @retry="gateway.checkNow(true)"
    />

    <GatewayAuthDialog
      :gateway-base-url="activeNode.baseUrl"
      :labels="authDialogLabels"
      :open="gatewayAuthRequired"
      reload-on-pair
      @paired="handlePaired"
      @update:open="setGatewayAuthRequired"
    />

    <Toaster :theme="toastTheme" position="bottom-center" />
  </div>
</template>

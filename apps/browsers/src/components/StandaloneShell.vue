<script lang="ts" setup>
import type { Component } from 'vue';

import type {
  GatewayAuthDialogLabels,
  GatewayConnectBannerLabels,
} from '@operon/common-ui';
import type { OperonEcosystemAppId } from '@operon/constants';

import { computed, watch } from 'vue';
import { RouterView } from 'vue-router';

import { GatewayAuthDialog, GatewayConnectBanner } from '@operon/common-ui';
import {
  OPERON_ECOSYSTEM_APPS,
  OPERON_ECOSYSTEM_URLS,
  OPERON_PORTFOLIO_URL,
} from '@operon/constants';
import {
  gatewayAuthRequired,
  getGatewayInstallInfo,
  setGatewayAuthRequired,
  setWebGatewayToken,
  useGatewayHeartbeat,
} from '@operon/kernel';
import { loadLocaleMessages } from '@operon/locales';
import { preferences, updatePreferences } from '@operon/preferences';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  OperonEcosystemSwitcher,
  OperonLanguageToggle,
  OperonLogo,
  OperonThemeToggleButton,
  toast,
  Toaster,
} from '@operon-core/shadcn-ui';

import { BookOpenCheck, ShoppingBag, Terminal } from '@lucide/vue';

import { $t } from '../locales';
import {
  GATEWAY_STATUS_NOTIFICATION_ID,
  useBrowserNotificationStore,
} from '../stores/notification';
import BrowserNotificationBell from './BrowserNotificationBell.vue';

defineOptions({ name: 'BrowserStandaloneShell' });

const ECOSYSTEM_ICON_MAP: Record<OperonEcosystemAppId, Component> = {
  browser: Terminal,
  quiz: BookOpenCheck,
  store: ShoppingBag,
};

const ecosystemApps = OPERON_ECOSYSTEM_APPS.map((app) => ({
  ...app,
  icon: ECOSYSTEM_ICON_MAP[app.id],
}));

const gateway = useGatewayHeartbeat({ intervalMs: 5000 });
const notificationStore = useBrowserNotificationStore();
const installInfo = getGatewayInstallInfo();
const browserLandingUrl = `${OPERON_ECOSYSTEM_URLS.landing}/browser`;

const isWindows = computed(() => installInfo.platform === 'windows');
const isSafari = computed(() => {
  if (typeof navigator === 'undefined') return false;
  return /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
});

const isDark = computed(() => preferences.theme.mode === 'dark');
const toastTheme = computed<'dark' | 'light'>(() =>
  isDark.value ? 'dark' : 'light',
);

const languageOptions = computed(() => [
  {
    label: $t('browsers.standalone_lang_en'),
    shortLabel: 'EN',
    value: 'en-US',
  },
  {
    label: $t('browsers.standalone_lang_vi'),
    shortLabel: 'VI',
    value: 'vi-VN',
  },
]);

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
        actionLabel: $t('browsers.standalone_auth_btn'),
        body: $t('browsers.standalone_auth_desc'),
        channels: ['in-app'],
        id: GATEWAY_STATUS_NOTIFICATION_ID,
        severity: 'warning',
        state: { action: 'gateway-connect' },
        title: $t('browsers.standalone_auth_title'),
      });
      return;
    }
    if (status === 'unreachable') {
      notificationStore.push({
        actionLabel: $t('browsers.standalone_pair_connect'),
        body: $t('browsers.standalone_cli_desc'),
        channels: ['in-app'],
        id: GATEWAY_STATUS_NOTIFICATION_ID,
        severity: 'warning',
        state: { action: 'gateway-connect' },
        title: $t('browsers.standalone_cli_title'),
      });
    }
  },
  { immediate: true },
);

function setThemeDark(dark: boolean) {
  updatePreferences({ theme: { mode: dark ? 'dark' : 'light' } });
}

async function setLocale(value: unknown) {
  const next = value === 'vi-VN' ? 'vi-VN' : 'en-US';
  updatePreferences({ app: { locale: next } });
  await loadLocaleMessages(next);
}

function handlePaired(token: string) {
  setWebGatewayToken(token);
  toast.success($t('browsers.standalone_pair_success'));
}
</script>

<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden bg-background">
    <header
      class="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-card/90 px-3 backdrop-blur-sm sm:px-4"
      data-testid="browser-standalone-header"
    >
      <a
        :href="browserLandingUrl"
        rel="noopener"
        class="inline-flex shrink-0 items-center gap-2 rounded-md p-0.5 transition-opacity hover:opacity-80"
        data-testid="browser-standalone-brand"
      >
        <OperonLogo
          :collapsed="true"
          :logo-size="22"
          :show-text="false"
          :theme="toastTheme"
          text="Browser"
        />
        <span class="text-sm font-semibold tracking-tight text-foreground">
          Browser
        </span>
      </a>

      <div class="flex shrink-0 items-center gap-1">
        <OperonLanguageToggle
          :aria-label="$t('browsers.standalone_lang_aria')"
          :model-value="preferences.app.locale"
          :options="languageOptions"
          :title="$t('browsers.standalone_lang_aria')"
          class="h-8 shrink-0 px-2 text-muted-foreground hover:text-foreground"
          show-short-label
          trigger-size="sm"
          trigger-variant="ghost"
          @update:model-value="setLocale"
        />
        <OperonThemeToggleButton
          :aria-label="$t('browsers.standalone_theme_aria')"
          :model-value="isDark"
          :title="$t('browsers.standalone_theme_aria')"
          class="size-8 shrink-0 text-muted-foreground hover:text-foreground"
          size="icon"
          variant="ghost"
          @update:model-value="setThemeDark"
        />
        <BrowserNotificationBell />
        <OperonEcosystemSwitcher
          :apps="ecosystemApps"
          :aria-label="$t('browsers.standalone_ecosystem_aria')"
          :current-badge-label="$t('browsers.standalone_ecosystem_current')"
          :footer-link="{
            label: $t('browsers.standalone_ecosystem_portfolio'),
            url: OPERON_PORTFOLIO_URL,
          }"
          :heading="$t('browsers.standalone_ecosystem_heading')"
          current-app-id="browser"
          trigger-size="icon-sm"
          trigger-variant="ghost"
        />
      </div>
    </header>

    <main class="min-h-0 flex-1 overflow-hidden">
      <RouterView />
    </main>

    <Dialog v-model:open="notificationStore.gatewayDialogOpen">
      <DialogContent class="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {{
              gatewayAuthRequired
                ? $t('browsers.standalone_auth_title')
                : $t('browsers.standalone_cli_title')
            }}
          </DialogTitle>
          <DialogDescription>
            {{
              gatewayAuthRequired
                ? $t('browsers.standalone_auth_desc')
                : $t('browsers.standalone_cli_desc')
            }}
          </DialogDescription>
        </DialogHeader>
        <GatewayConnectBanner
          :auth-required="gatewayAuthRequired"
          :install-command="installInfo.command"
          :is-checking="gateway.isProbing.value"
          :is-safari="isSafari"
          :is-windows="isWindows"
          :labels="bannerLabels"
          :releases-url="installInfo.releasesUrl"
          :status="gateway.status.value"
          @open-pair="
            notificationStore.gatewayDialogOpen = false;
            setGatewayAuthRequired(true);
          "
          @retry="gateway.checkNow(true)"
        />
      </DialogContent>
    </Dialog>

    <GatewayAuthDialog
      :labels="authDialogLabels"
      :open="gatewayAuthRequired"
      reload-on-pair
      @paired="handlePaired"
      @update:open="setGatewayAuthRequired"
    />

    <Toaster :theme="toastTheme" position="bottom-center" />
  </div>
</template>

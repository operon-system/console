<script setup lang="ts">
import type { SupportedLanguagesType } from '@operon/locales';

import type { PreviewTabKey } from './components/ConsolePreview.vue';
import type { CopyStatus } from './components/QuickstartTerminal.vue';

import { computed, onBeforeUnmount, ref } from 'vue';

import {
  preferences,
  updatePreferences,
  usePreferences,
} from '@operon/preferences';
import { openWindow } from '@operon/utils';

import { $t, loadLocaleMessages } from '#/locales';
import { copyToClipboard } from '#/utils/clipboard';
import {
  detectClientOs,
  getClientOsLabel,
  getPrioritizedOsList,
} from '#/utils/platform';

import ConsolePreview from './components/ConsolePreview.vue';
import FaqSection from './components/FaqSection.vue';
import FeaturesBentoSection from './components/FeaturesBentoSection.vue';
import LandingFooter from './components/LandingFooter.vue';
import LandingHeader from './components/LandingHeader.vue';
import LandingHero from './components/LandingHero.vue';
import LocalConsoleDialog from './components/LocalConsoleDialog.vue';
import QuickstartTerminal from './components/QuickstartTerminal.vue';
import TestimonialsSection from './components/TestimonialsSection.vue';

defineOptions({ name: 'LandingPage' });

const EXTERNAL_URLS = {
  docs: 'https://docs.tuquet.com',
  github: 'https://github.com/operon-system/operon',
  releases: 'https://github.com/operon-system/operon/releases',
} as const;

const LOCAL_CONSOLE_URL = 'http://localhost:5320';
const LOCAL_CONSOLE_CMD = 'opn web';
const RELEASE_DOWNLOAD_BASE = `${EXTERNAL_URLS.releases}/latest/download`;

const INSTALL_COMMANDS = {
  unix: `curl -fsSL ${RELEASE_DOWNLOAD_BASE}/install.sh | sh`,
  windows: `irm ${RELEASE_DOWNLOAD_BASE}/install.ps1 | iex`,
} as const;

const clientOs = detectClientOs();

const { isDark } = usePreferences();
const activePreviewTab = ref<PreviewTabKey>('agent-browser');
const copyStatus = ref<CopyStatus>('idle');
const consoleDialogOpen = ref(false);
const consoleCmdCopied = ref(false);
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;
let dialogCopyTimer: ReturnType<typeof setTimeout> | undefined;

onBeforeUnmount(() => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
  }
  if (dialogCopyTimer) {
    clearTimeout(dialogCopyTimer);
  }
});

const currentLocale = computed<SupportedLanguagesType>(() =>
  preferences.app.locale === 'vi-VN' ? 'vi-VN' : 'en-US',
);

const logoSrc = computed(() =>
  isDark.value
    ? preferences.logo.sourceDark || '/logo.svg'
    : preferences.logo.source || '/logo.svg',
);

const primaryInstallCommand = computed(() =>
  clientOs === 'windows' ? INSTALL_COMMANDS.windows : INSTALL_COMMANDS.unix,
);

const desktopCtaLabel = computed(() =>
  $t('landing.ctaDesktopOs', { os: getClientOsLabel(clientOs) }),
);

const prioritizedOsLinks = computed(() => getPrioritizedOsList(clientOs));

const heroCopyLabel = computed(() => {
  if (copyStatus.value === 'copied') {
    return $t('landing.ctaCopiedCli');
  }
  if (copyStatus.value === 'failed') {
    return $t('landing.ctaCopyFailed');
  }
  return $t('landing.ctaCopyCli');
});

async function copyInstallCommand(
  command: string = primaryInstallCommand.value,
) {
  const ok = await copyToClipboard(command);
  copyStatus.value = ok ? 'copied' : 'failed';
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
  }
  copyResetTimer = setTimeout(() => {
    copyStatus.value = 'idle';
  }, 2200);
}

async function copyLocalConsoleCommand() {
  const ok = await copyToClipboard(LOCAL_CONSOLE_CMD);
  if (!ok) {
    return;
  }
  consoleCmdCopied.value = true;
  if (dialogCopyTimer) {
    clearTimeout(dialogCopyTimer);
  }
  dialogCopyTimer = setTimeout(() => {
    consoleCmdCopied.value = false;
  }, 2000);
}

function toggleTheme() {
  updatePreferences({
    theme: {
      mode: isDark.value ? 'light' : 'dark',
    },
  });
}

function openExternalLink(target: keyof typeof EXTERNAL_URLS) {
  openWindow(EXTERNAL_URLS[target], { target: '_blank' });
}

function openLocalConsolePage() {
  consoleDialogOpen.value = false;
  openWindow(LOCAL_CONSOLE_URL, { target: '_blank' });
}

function scrollToTarget(targetId: string, previewTab?: PreviewTabKey) {
  if (previewTab) {
    activePreviewTab.value = previewTab;
  }
  if (typeof document === 'undefined') {
    return;
  }
  document
    .querySelector(`#${targetId}`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function handleLocaleChange(value: unknown) {
  const nextLocale: SupportedLanguagesType =
    value === 'vi-VN' ? 'vi-VN' : 'en-US';
  updatePreferences({
    app: {
      locale: nextLocale,
    },
  });
  await loadLocaleMessages(nextLocale);
}
</script>

<template>
  <div
    class="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-background text-foreground"
  >
    <LandingHeader
      :current-locale="currentLocale"
      :is-dark="isDark"
      :logo-src="logoSrc"
      @change-locale="handleLocaleChange"
      @navigate="scrollToTarget"
      @open-external="openExternalLink"
      @toggle-theme="toggleTheme"
    />

    <main class="relative flex w-full flex-1 flex-col">
      <div
        class="relative w-full overflow-x-clip border-b border-border/50 bg-[radial-gradient(ellipse_75%_55%_at_50%_-5%,hsl(var(--primary)/0.12),transparent_70%)]"
      >
        <LandingHero
          :copy-status="copyStatus"
          :desktop-cta-label="desktopCtaLabel"
          :hero-copy-label="heroCopyLabel"
          @copy-install="copyInstallCommand()"
          @open-local-console="consoleDialogOpen = true"
          @open-releases="openExternalLink('releases')"
        />

        <section
          id="quickstart"
          data-section="quickstart"
          class="relative z-10 mx-auto w-full max-w-4xl scroll-mt-20 px-4 pb-12 sm:px-8 sm:pb-16 lg:px-10 lg:pb-20"
        >
          <QuickstartTerminal
            :client-os="clientOs"
            :commands="INSTALL_COMMANDS"
            :copy-status="copyStatus"
            @copy="copyInstallCommand"
          />
        </section>
      </div>

      <ConsolePreview v-model:active-tab="activePreviewTab" />

      <FeaturesBentoSection />

      <TestimonialsSection />

      <FaqSection />
    </main>

    <LandingFooter
      :prioritized-os-links="prioritizedOsLinks"
      @open-external="openExternalLink"
    />

    <LocalConsoleDialog
      v-model:open="consoleDialogOpen"
      :command-copied="consoleCmdCopied"
      :local-command="LOCAL_CONSOLE_CMD"
      @confirm-open="openLocalConsolePage"
      @copy-command="copyLocalConsoleCommand"
    />
  </div>
</template>

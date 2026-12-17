<script setup lang="ts">
import type { SupportedLanguagesType } from '@operon/locales';

import type { CopyStatus } from './components/QuickstartTerminal.vue';

import { computed, onBeforeUnmount, ref } from 'vue';

import {
  preferences,
  updatePreferences,
  usePreferences,
} from '@operon/preferences';
import { openWindow } from '@operon/utils';

import { Badge } from '@operon-core/shadcn-ui';

import { $t, loadLocaleMessages } from '#/locales';
import { copyToClipboard } from '#/utils/clipboard';
import {
  detectClientOs,
  getClientOsLabel,
  getPrioritizedOsList,
} from '#/utils/platform';

import FaqSection from './components/FaqSection.vue';
import FeaturesBentoSection from './components/FeaturesBentoSection.vue';
import HeroCarousel from './components/HeroCarousel.vue';
import HybridInteractionSection from './components/HybridInteractionSection.vue';
import LandingFooter from './components/LandingFooter.vue';
import LandingHeader from './components/LandingHeader.vue';
import LandingHero from './components/LandingHero.vue';
import QuickstartTerminal from './components/QuickstartTerminal.vue';

defineOptions({ name: 'LandingPage' });

const EXTERNAL_URLS = {
  docs: 'https://docs.tuquet.com',
  github: 'https://github.com/operon-system/operon',
  releases: 'https://github.com/operon-system/operon/releases',
} as const;

const RELEASE_DOWNLOAD_BASE = `${EXTERNAL_URLS.releases}/latest/download`;

const INSTALL_COMMANDS = {
  unix: `curl -fsSL ${RELEASE_DOWNLOAD_BASE}/install.sh | sh`,
  windows: `irm ${RELEASE_DOWNLOAD_BASE}/install.ps1 | iex`,
} as const;

const clientOs = detectClientOs();

const { isDark } = usePreferences();
const copyStatus = ref<CopyStatus>('idle');
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;

onBeforeUnmount(() => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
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

function scrollToTarget(targetId: string) {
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
    data-testid="landing-page"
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

    <main
      data-testid="landing-main"
      class="relative flex w-full flex-1 flex-col"
    >
      <LandingHero
        :copy-status="copyStatus"
        :desktop-cta-label="desktopCtaLabel"
        :hero-copy-label="heroCopyLabel"
        @copy-install="copyInstallCommand()"
        @open-releases="openExternalLink('releases')"
      />

      <section
        id="quickstart"
        data-section="quickstart"
        data-testid="quickstart-section"
        class="w-full scroll-mt-20 border-b border-border/50 bg-muted/20 py-14 sm:py-20"
      >
        <div
          class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 sm:px-8 lg:px-10"
        >
          <div class="flex flex-col items-center gap-2 text-center">
            <Badge variant="outline" class="w-fit">
              {{ $t('landing.terminalCallout') }}
            </Badge>
            <h2
              data-testid="quickstart-title"
              class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              {{ $t('landing.quickstartTitle') }}
            </h2>
            <p class="max-w-xl text-sm text-muted-foreground">
              {{ $t('landing.quickstartSubtitle') }}
            </p>
          </div>

          <QuickstartTerminal
            :client-os="clientOs"
            :commands="INSTALL_COMMANDS"
            :copy-status="copyStatus"
            @copy="copyInstallCommand"
          />
        </div>
      </section>

      <section
        id="hero-carousel"
        data-section="hero-carousel"
        data-testid="hero-carousel-section"
        class="w-full border-b border-border/50 bg-background py-12 sm:py-16"
      >
        <div
          class="mx-auto flex w-full max-w-7xl justify-center px-4 sm:px-8 lg:px-10"
        >
          <HeroCarousel />
        </div>
      </section>

      <FeaturesBentoSection />

      <HybridInteractionSection />

      <FaqSection />
    </main>

    <LandingFooter
      :prioritized-os-links="prioritizedOsLinks"
      @open-external="openExternalLink"
    />
  </div>
</template>

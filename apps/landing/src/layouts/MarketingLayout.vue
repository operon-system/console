<script setup lang="ts">
import type { SupportedLanguagesType } from '@operon/locales';

import type { HeaderMode } from '#/views/landing/components/LandingHeader.vue';

import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';

import {
  preferences,
  updatePreferences,
  usePreferences,
} from '@operon/preferences';
import { openWindow } from '@operon/utils';

import { EXTERNAL_URLS } from '#/data/products';
import { loadLocaleMessages } from '#/locales';
import { detectClientOs, getPrioritizedOsList } from '#/utils/platform';
import LandingFooter from '#/views/landing/components/LandingFooter.vue';
import LandingHeader from '#/views/landing/components/LandingHeader.vue';

defineOptions({ name: 'MarketingLayout' });

const props = withDefaults(
  defineProps<{
    mode?: HeaderMode;
  }>(),
  {
    mode: 'home',
  },
);

const route = useRoute();
const { isDark } = usePreferences();

// Default deterministically to 'windows' during SSG to prevent hydration mismatch.
const clientOs = ref<'linux' | 'macos' | 'windows'>('windows');

onMounted(() => {
  clientOs.value = detectClientOs();
});

const currentLocale = computed<SupportedLanguagesType>(() => {
  if (import.meta.env.SSR && route.meta.staticLocale === 'vi-VN') {
    return 'vi-VN';
  }
  return preferences.app.locale === 'vi-VN' ? 'vi-VN' : 'en-US';
});

const logoSrc = computed(() =>
  isDark.value
    ? preferences.logo.sourceDark || '/logo.svg'
    : preferences.logo.source || '/logo.svg',
);

const prioritizedOsLinks = computed(() => getPrioritizedOsList(clientOs.value));

function toggleTheme() {
  updatePreferences({
    theme: {
      mode: isDark.value ? 'light' : 'dark',
    },
  });
}

function openExternalLink(target: 'docs' | 'github' | 'releases') {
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
      :mode="props.mode"
      @change-locale="handleLocaleChange"
      @navigate="scrollToTarget"
      @open-external="openExternalLink"
      @toggle-theme="toggleTheme"
    />

    <main
      data-testid="landing-main"
      class="relative flex w-full flex-1 flex-col"
    >
      <slot :client-os="clientOs" :current-locale="currentLocale"></slot>
    </main>

    <LandingFooter
      :prioritized-os-links="prioritizedOsLinks"
      @open-external="openExternalLink"
    />
  </div>
</template>

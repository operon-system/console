<script setup lang="ts">
import type { ClientOs } from '#/utils/platform';
import type { CopyStatus } from '#/views/landing/components/QuickstartTerminal.vue';

import { computed, onBeforeUnmount, ref } from 'vue';

import { openWindow } from '@operon/utils';

import CtaBannerSection from '#/components/CtaBannerSection.vue';
import SectionHeader from '#/components/SectionHeader.vue';
import { usePageSeo } from '#/composables/usePageSeo';
import {
  EXTERNAL_URLS,
  getProductById,
  INSTALL_COMMANDS,
  SITE_ORIGIN,
} from '#/data/products';
import MarketingLayout from '#/layouts/MarketingLayout.vue';
import { $t } from '#/locales';
import { copyToClipboard } from '#/utils/clipboard';
import { getClientOsLabel } from '#/utils/platform';
import FaqSection from '#/views/landing/components/FaqSection.vue';
import FeaturesBentoSection from '#/views/landing/components/FeaturesBentoSection.vue';
import HeroCarousel from '#/views/landing/components/HeroCarousel.vue';
import HybridInteractionSection from '#/views/landing/components/HybridInteractionSection.vue';
import LandingHero from '#/views/landing/components/LandingHero.vue';
import QuickstartTerminal from '#/views/landing/components/QuickstartTerminal.vue';

defineOptions({ name: 'BrowserModulePage' });

const browserProduct = getProductById('browser');
const copyStatus = ref<CopyStatus>('idle');
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;

onBeforeUnmount(() => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
  }
});

const heroCopyLabel = computed(() => {
  if (copyStatus.value === 'copied') {
    return $t('landing.ctaCopiedCli');
  }
  if (copyStatus.value === 'failed') {
    return $t('landing.ctaCopyFailed');
  }
  return $t('landing.ctaCopyCli');
});

const browserFaqs = computed(() => [
  {
    answer: $t('landing.faq1A'),
    question: $t('landing.faq1Q'),
    value: 'faq-1',
  },
  {
    answer: $t('landing.faq2A'),
    question: $t('landing.faq2Q'),
    value: 'faq-2',
  },
  {
    answer: $t('landing.faq3A'),
    question: $t('landing.faq3Q'),
    value: 'faq-3',
  },
  {
    answer: $t('landing.faq4A'),
    question: $t('landing.faq4Q'),
    value: 'faq-4',
  },
  {
    answer: $t('landing.faq5A'),
    question: $t('landing.faq5Q'),
    value: 'faq-5',
  },
  {
    answer: $t('landing.faq6A'),
    question: $t('landing.faq6Q'),
    value: 'faq-6',
  },
]);

usePageSeo({
  description: () => $t(browserProduct.i18n.seoDescriptionKey),
  faqs: browserFaqs,
  jsonLdGraph: () => [
    {
      '@id': `${SITE_ORIGIN}/browser#app`,
      '@type': browserProduct.schema.type,
      applicationCategory: browserProduct.schema.applicationCategory,
      description: $t(browserProduct.i18n.seoDescriptionKey),
      featureList: browserProduct.schema.featureList,
      inLanguage: browserProduct.schema.inLanguage,
      isAccessibleForFree: true,
      name: $t(browserProduct.i18n.nameKey),
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      operatingSystem: browserProduct.schema.operatingSystem,
      publisher: {
        '@type': 'Organization',
        name: 'Operon',
        sameAs: [EXTERNAL_URLS.github],
        url: `${SITE_ORIGIN}/`,
      },
      url: `${SITE_ORIGIN}/browser`,
    },
  ],
  lang: 'en',
  ogImageAlt: browserProduct.ogImageAlt,
  ogImagePath: browserProduct.ogImagePath,
  path: browserProduct.routePath,
  title: () => $t(browserProduct.i18n.seoTitleKey),
});

function getInstallCommand(os: ClientOs): string {
  return os === 'windows'
    ? INSTALL_COMMANDS.windows
    : INSTALL_COMMANDS.unix || INSTALL_COMMANDS.windows;
}

async function copyInstallCommand(command: string) {
  const ok = await copyToClipboard(command);
  copyStatus.value = ok ? 'copied' : 'failed';
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
  }
  copyResetTimer = setTimeout(() => {
    copyStatus.value = 'idle';
  }, 2200);
}

function openReleases() {
  openWindow(EXTERNAL_URLS.releases, { target: '_blank' });
}
</script>

<template>
  <MarketingLayout v-slot="{ clientOs }" mode="browser">
    <LandingHero
      :copy-status="copyStatus"
      :desktop-cta-label="
        $t('landing.ctaDesktopOs', { os: getClientOsLabel(clientOs) })
      "
      :hero-copy-label="heroCopyLabel"
      @copy-install="copyInstallCommand(getInstallCommand(clientOs))"
      @open-releases="openReleases"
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
        <SectionHeader
          :badge="$t('landing.terminalCallout')"
          badge-variant="outline"
          :subtitle="$t('landing.quickstartSubtitle')"
          :title="$t('landing.quickstartTitle')"
          title-test-id="quickstart-title"
        />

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

    <FaqSection :items="browserFaqs" />

    <CtaBannerSection
      :primary-label="$t('landing.homeQuizCta')"
      primary-to="/quiz"
      :secondary-label="$t('landing.navHome')"
      secondary-to="/"
      :subtitle="$t('landing.browserCrossCtaSubtitle')"
      test-id="browser-cross-cta-section"
      :title="$t('landing.browserCrossCtaTitle')"
    />
  </MarketingLayout>
</template>

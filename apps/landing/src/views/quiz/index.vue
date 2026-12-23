<script setup lang="ts">
import { computed } from 'vue';

import { Button, CardContent } from '@operon-core/shadcn-ui';

import {
  ArrowDown,
  BookOpenCheck,
  ExternalLink,
  FileUp,
  Library,
  Printer,
  Share2,
  Sparkles,
  Volume2,
  WifiOff,
} from '@lucide/vue';

import CtaBannerSection from '#/components/CtaBannerSection.vue';
import FeatureGridSection from '#/components/FeatureGridSection.vue';
import ModuleHero from '#/components/ModuleHero.vue';
import ScrollReveal from '#/components/ScrollReveal.vue';
import SectionHeader from '#/components/SectionHeader.vue';
import SpotlightCard from '#/components/SpotlightCard.vue';
import { usePageSeo } from '#/composables/usePageSeo';
import { EXTERNAL_URLS, getProductById, SITE_ORIGIN } from '#/data/products';
import MarketingLayout from '#/layouts/MarketingLayout.vue';
import { $t } from '#/locales';
import FaqSection from '#/views/landing/components/FaqSection.vue';

import QuizPreviewFrame from './components/QuizPreviewFrame.vue';

defineOptions({ name: 'QuizModulePage' });

const quizProduct = getProductById('quiz');

const quizPillars = computed(() =>
  quizProduct.i18n.pillarKeys.map((key) => $t(key)),
);

const quizFeatures = computed(() => [
  {
    description: $t('landing.quizFeat1Desc'),
    icon: Library,
    id: 'packs',
    title: $t('landing.quizFeat1Title'),
  },
  {
    description: $t('landing.quizFeat2Desc'),
    icon: WifiOff,
    id: 'offline',
    title: $t('landing.quizFeat2Title'),
  },
  {
    description: $t('landing.quizFeat3Desc'),
    icon: Volume2,
    id: 'tts',
    title: $t('landing.quizFeat3Title'),
  },
  {
    description: $t('landing.quizFeat4Desc'),
    icon: Sparkles,
    id: 'practice',
    title: $t('landing.quizFeat4Title'),
  },
  {
    description: $t('landing.quizFeat5Desc'),
    icon: FileUp,
    id: 'import',
    title: $t('landing.quizFeat5Title'),
  },
  {
    description: $t('landing.quizFeat6Desc'),
    icon: Printer,
    id: 'share-print',
    title: $t('landing.quizFeat6Title'),
  },
]);

const quizSteps = computed(() => [
  {
    description: $t('landing.quizStep1Desc'),
    icon: Library,
    number: '01',
    title: $t('landing.quizStep1Title'),
  },
  {
    description: $t('landing.quizStep2Desc'),
    icon: Volume2,
    number: '02',
    title: $t('landing.quizStep2Title'),
  },
  {
    description: $t('landing.quizStep3Desc'),
    icon: Share2,
    number: '03',
    title: $t('landing.quizStep3Title'),
  },
]);

const quizFaqs = computed(() => [
  {
    answer: $t('landing.quizFaq1A'),
    question: $t('landing.quizFaq1Q'),
    value: 'quiz-faq-1',
  },
  {
    answer: $t('landing.quizFaq2A'),
    question: $t('landing.quizFaq2Q'),
    value: 'quiz-faq-2',
  },
  {
    answer: $t('landing.quizFaq3A'),
    question: $t('landing.quizFaq3Q'),
    value: 'quiz-faq-3',
  },
  {
    answer: $t('landing.quizFaq4A'),
    question: $t('landing.quizFaq4Q'),
    value: 'quiz-faq-4',
  },
]);

usePageSeo({
  description: () => $t(quizProduct.i18n.seoDescriptionKey),
  faqs: quizFaqs,
  jsonLdGraph: () => [
    {
      '@id': `${SITE_ORIGIN}/quiz#app`,
      '@type': quizProduct.schema.type,
      applicationCategory: quizProduct.schema.applicationCategory,
      description: $t(quizProduct.i18n.seoDescriptionKey),
      featureList: quizProduct.schema.featureList,
      inLanguage: quizProduct.schema.inLanguage,
      isAccessibleForFree: true,
      name: $t(quizProduct.i18n.nameKey),
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      operatingSystem: quizProduct.schema.operatingSystem,
      publisher: {
        '@type': 'Organization',
        name: 'Operon',
        sameAs: [EXTERNAL_URLS.github],
        url: `${SITE_ORIGIN}/`,
      },
      url: EXTERNAL_URLS.quizApp,
    },
  ],
  lang: 'vi',
  ogImageAlt: quizProduct.ogImageAlt,
  ogImagePath: quizProduct.ogImagePath,
  path: quizProduct.routePath,
  title: () => $t(quizProduct.i18n.seoTitleKey),
});

function scrollToFeatures() {
  if (typeof document === 'undefined') {
    return;
  }
  document
    .querySelector('#quiz-features')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
</script>

<template>
  <MarketingLayout mode="quiz">
    <ModuleHero
      :badge="$t('landing.quizHeroBadge')"
      :badge-icon="BookOpenCheck"
      :pillars="quizPillars"
      section-test-id="quiz-hero-section"
      :subtitle="$t('landing.quizHeroSubtitle')"
      :title="$t('landing.quizHeroTitle')"
      title-test-id="quiz-hero-title"
    >
      <template #actions>
        <Button as-child size="lg" data-testid="quiz-open-app-btn">
          <a
            :href="EXTERNAL_URLS.quizApp"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>{{ $t('landing.quizOpenAppCta') }}</span>
            <ExternalLink data-icon="inline-end" />
          </a>
        </Button>

        <Button
          size="lg"
          variant="outline"
          data-testid="quiz-explore-features-btn"
          @click="scrollToFeatures"
        >
          <ArrowDown data-icon="inline-start" />
          <span>{{ $t('landing.quizExploreFeaturesCta') }}</span>
        </Button>
      </template>

      <template #visual>
        <QuizPreviewFrame />
      </template>
    </ModuleHero>

    <FeatureGridSection
      id="quiz-features"
      :badge="$t('landing.quizFeaturesBadge')"
      :columns="3"
      :items="quizFeatures"
      muted
      :subtitle="$t('landing.quizFeaturesSubtitle')"
      test-id="quiz-features-section"
      :title="$t('landing.quizFeaturesTitle')"
    />

    <section
      id="quiz-workflow"
      data-section="quiz-workflow"
      data-testid="quiz-workflow-section"
      class="w-full scroll-mt-20 border-b border-border/50 bg-background py-14 sm:py-20"
    >
      <div
        class="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 sm:px-8 lg:px-10"
      >
        <SectionHeader
          :badge="$t('landing.quizWorkflowBadge')"
          :subtitle="$t('landing.quizWorkflowSubtitle')"
          :title="$t('landing.quizWorkflowTitle')"
          title-test-id="quiz-workflow-title"
        />

        <div class="grid grid-cols-1 gap-5 md:grid-cols-3">
          <ScrollReveal
            v-for="(step, idx) in quizSteps"
            :key="step.number"
            :delay-ms="idx * 60"
            class="h-full"
          >
            <SpotlightCard class="h-full gap-0 border-border/70 bg-card/85 p-0">
              <CardContent class="flex h-full flex-col gap-3 p-6">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-xs font-semibold text-primary">
                    {{ step.number }}
                  </span>
                  <component
                    :is="step.icon"
                    class="size-4 text-muted-foreground"
                  />
                </div>
                <h3
                  class="text-base font-semibold tracking-tight text-foreground"
                >
                  {{ step.title }}
                </h3>
                <p
                  class="text-xs leading-relaxed text-muted-foreground sm:text-sm"
                >
                  {{ step.description }}
                </p>
              </CardContent>
            </SpotlightCard>
          </ScrollReveal>
        </div>
      </div>
    </section>

    <FaqSection
      :badge="$t('landing.faqBadge')"
      :items="quizFaqs"
      :subtitle="$t('landing.quizFaqSubtitle')"
      :title="$t('landing.quizFaqTitle')"
    />

    <CtaBannerSection
      primary-external
      :primary-label="$t('landing.quizOpenAppCta')"
      :primary-to="EXTERNAL_URLS.quizApp"
      :secondary-label="$t('landing.homeBrowserCta')"
      secondary-to="/browser"
      :subtitle="$t('landing.quizCtaSubtitle')"
      test-id="quiz-cta-section"
      :title="$t('landing.quizCtaTitle')"
    />
  </MarketingLayout>
</template>

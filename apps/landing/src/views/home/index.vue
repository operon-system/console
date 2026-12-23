<script setup lang="ts">
import type { Component } from 'vue';

import type { OperonProductId } from '#/data/products';

import { computed } from 'vue';

import { Button } from '@operon-core/shadcn-ui';

import {
  ArrowDown,
  BookOpenCheck,
  Bot,
  Database,
  ExternalLink,
  Layers,
  LockKeyhole,
  PackageCheck,
  ShieldCheck,
} from '@lucide/vue';

import CtaBannerSection from '#/components/CtaBannerSection.vue';
import FeatureGridSection from '#/components/FeatureGridSection.vue';
import ModuleHero from '#/components/ModuleHero.vue';
import ProductCard from '#/components/ProductCard.vue';
import SectionHeader from '#/components/SectionHeader.vue';
import { usePageSeo } from '#/composables/usePageSeo';
import { EXTERNAL_URLS, OPERON_PRODUCTS, SITE_ORIGIN } from '#/data/products';
import MarketingLayout from '#/layouts/MarketingLayout.vue';
import { $t } from '#/locales';
import FaqSection from '#/views/landing/components/FaqSection.vue';

import EcosystemOrbitFrame from './components/EcosystemOrbitFrame.vue';

defineOptions({ name: 'HomeEcosystemPage' });

const productIcons: Record<OperonProductId, Component> = {
  browser: Bot,
  quiz: BookOpenCheck,
};

const ecosystemPillars = computed(() => [
  $t('landing.homePillar1'),
  $t('landing.homePillar2'),
  $t('landing.homePillar3'),
]);

const sharedPrinciples = computed(() => [
  {
    description: $t('landing.homePrinciple1Desc'),
    icon: Database,
    id: 'local-first',
    title: $t('landing.homePrinciple1Title'),
  },
  {
    description: $t('landing.homePrinciple2Desc'),
    icon: LockKeyhole,
    id: 'no-lockin',
    title: $t('landing.homePrinciple2Title'),
  },
  {
    description: $t('landing.homePrinciple3Desc'),
    icon: ShieldCheck,
    id: 'data-control',
    title: $t('landing.homePrinciple3Title'),
  },
  {
    description: $t('landing.homePrinciple4Desc'),
    icon: PackageCheck,
    id: 'packaged',
    title: $t('landing.homePrinciple4Title'),
  },
]);

const homeFaqs = computed(() => [
  {
    answer: $t('landing.homeFaq1A'),
    question: $t('landing.homeFaq1Q'),
    value: 'home-faq-1',
  },
  {
    answer: $t('landing.homeFaq2A'),
    question: $t('landing.homeFaq2Q'),
    value: 'home-faq-2',
  },
  {
    answer: $t('landing.homeFaq3A'),
    question: $t('landing.homeFaq3Q'),
    value: 'home-faq-3',
  },
  {
    answer: $t('landing.homeFaq4A'),
    question: $t('landing.homeFaq4Q'),
    value: 'home-faq-4',
  },
]);

usePageSeo({
  description: () => $t('landing.seoHomeDesc'),
  faqs: homeFaqs,
  jsonLdGraph: () => [
    {
      '@id': `${SITE_ORIGIN}/#website`,
      '@type': 'WebSite',
      description: $t('landing.seoHomeDesc'),
      inLanguage: 'en',
      name: 'Operon',
      url: `${SITE_ORIGIN}/`,
    },
    {
      '@id': `${SITE_ORIGIN}/#organization`,
      '@type': 'Organization',
      name: 'Operon',
      sameAs: [EXTERNAL_URLS.github],
      url: `${SITE_ORIGIN}/`,
    },
    {
      '@id': `${SITE_ORIGIN}/#ecosystem`,
      '@type': 'CollectionPage',
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: OPERON_PRODUCTS.map((product, index) => ({
          name: $t(product.i18n.nameKey),
          position: index + 1,
          url: `${SITE_ORIGIN}${product.routePath}`,
        })),
      },
      name: $t('landing.seoHomeTitle'),
      url: `${SITE_ORIGIN}/`,
    },
  ],
  lang: 'en',
  ogImageAlt: 'Operon: Local-first software ecosystem',
  ogImagePath: '/og-image.png',
  path: '/',
  title: () => $t('landing.seoHomeTitle'),
});

function scrollToProducts() {
  if (typeof document === 'undefined') {
    return;
  }
  document
    .querySelector('#products')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
</script>

<template>
  <MarketingLayout mode="home">
    <ModuleHero
      :badge="$t('landing.homeHeroBadge')"
      :badge-icon="Layers"
      :pillars="ecosystemPillars"
      section-test-id="home-hero-section"
      :subtitle="$t('landing.homeHeroSubtitle')"
      :title="$t('landing.homeHeroTitle')"
      title-test-id="home-hero-title"
    >
      <template #actions>
        <Button
          size="lg"
          data-testid="home-explore-products-btn"
          @click="scrollToProducts"
        >
          <ArrowDown data-icon="inline-start" />
          <span>{{ $t('landing.navExploreApps') }}</span>
        </Button>

        <Button as-child size="lg" variant="outline">
          <a
            :href="EXTERNAL_URLS.github"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="home-github-btn"
          >
            <span>{{ $t('landing.navGithub') }}</span>
            <ExternalLink data-icon="inline-end" />
          </a>
        </Button>
      </template>

      <template #visual>
        <EcosystemOrbitFrame />
      </template>
    </ModuleHero>

    <section
      id="products"
      data-section="products"
      data-testid="home-products-section"
      class="w-full scroll-mt-20 border-b border-border/50 bg-muted/20 py-14 sm:py-20"
    >
      <div
        class="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 sm:px-8 lg:px-10"
      >
        <SectionHeader
          :badge="$t('landing.homeProductsBadge')"
          :subtitle="$t('landing.homeProductsSubtitle')"
          :title="$t('landing.homeProductsTitle')"
          title-test-id="home-products-title"
        />

        <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <ProductCard
            v-for="product in OPERON_PRODUCTS"
            :key="product.id"
            :cta-label="$t(product.i18n.ctaLabelKey)"
            :distribution-label="$t(product.i18n.distributionKey)"
            :external-label="
              product.externalAppUrl ? $t('landing.quizOpenAppCta') : undefined
            "
            :external-url="product.externalAppUrl"
            :icon="productIcons[product.iconKey]"
            :name="$t(product.i18n.nameKey)"
            :pillars="product.i18n.pillarKeys.map((key) => $t(key))"
            :route-path="product.routePath"
            :summary="$t(product.i18n.summaryKey)"
            :tagline="$t(product.i18n.taglineKey)"
            :test-id="`home-product-card-${product.id}`"
          />
        </div>
      </div>
    </section>

    <FeatureGridSection
      id="principles"
      :badge="$t('landing.homePrinciplesBadge')"
      :columns="4"
      :items="sharedPrinciples"
      :subtitle="$t('landing.homePrinciplesSubtitle')"
      test-id="home-principles-section"
      :title="$t('landing.homePrinciplesTitle')"
    />

    <FaqSection
      :badge="$t('landing.faqBadge')"
      :items="homeFaqs"
      :subtitle="$t('landing.homeFaqSubtitle')"
      :title="$t('landing.homeFaqTitle')"
    />

    <CtaBannerSection
      :primary-label="$t('landing.homeBrowserCta')"
      primary-to="/browser"
      :secondary-label="$t('landing.homeQuizCta')"
      secondary-to="/quiz"
      :subtitle="$t('landing.homeCtaSubtitle')"
      test-id="home-cta-section"
      :title="$t('landing.homeCtaTitle')"
    />
  </MarketingLayout>
</template>

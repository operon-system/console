import type { ComputedRef, MaybeRefOrGetter } from 'vue';

import { computed, toValue } from 'vue';

import { useHead, useSeoMeta } from '@unhead/vue';

import { SITE_ORIGIN } from '#/data/products';

export interface PageFaqSchemaItem {
  answer: string;
  question: string;
}

export interface PageSeoOptions {
  description: MaybeRefOrGetter<string>;
  faqs?: MaybeRefOrGetter<readonly PageFaqSchemaItem[]>;
  jsonLdGraph?: MaybeRefOrGetter<Record<string, unknown>[]>;
  lang?: MaybeRefOrGetter<'en' | 'vi'>;
  noindex?: boolean;
  ogImageAlt?: string;
  ogImagePath?: string;
  path: string;
  title: MaybeRefOrGetter<string>;
}

export function buildFaqSchema(
  items: readonly PageFaqSchemaItem[],
): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
      name: item.question,
    })),
  };
}

export function usePageSeo(options: PageSeoOptions): void {
  const canonicalUrl = computed(() => {
    const normalizedPath = options.path === '/' ? '/' : options.path;
    return `${SITE_ORIGIN}${normalizedPath}`;
  });

  const ogImageUrl = computed(
    () => `${SITE_ORIGIN}${options.ogImagePath ?? '/og-image.png'}`,
  );

  const ogLocale: ComputedRef<string> = computed(() =>
    toValue(options.lang) === 'vi' ? 'vi_VN' : 'en_US',
  );

  const documentTitle = computed(() => {
    const raw = toValue(options.title);
    if (!raw || raw.includes('Operon')) {
      return raw;
    }
    return `${raw} — Operon`;
  });

  useSeoMeta({
    description: () => toValue(options.description),
    ogDescription: () => toValue(options.description),
    ogImage: () => ogImageUrl.value,
    ogImageAlt: () =>
      options.ogImageAlt ?? 'Operon: Local-first software ecosystem',
    ogImageHeight: 630,
    ogImageType: 'image/png',
    ogImageWidth: 1200,
    ogLocale: () => ogLocale.value,
    ogSiteName: 'Operon',
    ogTitle: () => documentTitle.value,
    ogType: 'website',
    ogUrl: () => canonicalUrl.value,
    robots: options.noindex
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large',
    title: () => documentTitle.value,
    twitterCard: 'summary_large_image',
    twitterDescription: () => toValue(options.description),
    twitterImage: () => ogImageUrl.value,
    twitterImageAlt: () =>
      options.ogImageAlt ?? 'Operon: Local-first software ecosystem',
    twitterTitle: () => documentTitle.value,
  });

  useHead(() => {
    const graph: Record<string, unknown>[] = [
      ...(toValue(options.jsonLdGraph) ?? []),
    ];
    const faqList = toValue(options.faqs) ?? [];
    if (faqList.length > 0) {
      graph.push(buildFaqSchema(faqList));
    }

    return {
      htmlAttrs: {
        lang: toValue(options.lang) ?? 'en',
      },
      link: options.noindex
        ? []
        : [{ href: canonicalUrl.value, rel: 'canonical' }],
      script:
        graph.length > 0
          ? [
              {
                innerHTML: JSON.stringify({
                  '@context': 'https://schema.org',
                  '@graph': graph,
                }),
                type: 'application/ld+json',
              },
            ]
          : [],
    };
  });
}

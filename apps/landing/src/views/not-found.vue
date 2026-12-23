<script setup lang="ts">
import { RouterLink } from 'vue-router';

import { Button } from '@operon-core/shadcn-ui';

import { ArrowLeft } from '@lucide/vue';

import { usePageSeo } from '#/composables/usePageSeo';
import MarketingLayout from '#/layouts/MarketingLayout.vue';
import { $t } from '#/locales';

defineOptions({ name: 'NotFoundPage' });

usePageSeo({
  description: () => $t('landing.notFoundDesc'),
  lang: 'en',
  noindex: true,
  path: '/404',
  title: () => $t('landing.notFoundTitle'),
});
</script>

<template>
  <MarketingLayout mode="home">
    <section
      data-testid="not-found-section"
      class="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center sm:px-8"
    >
      <p
        class="font-mono text-xs font-medium tracking-[0.22em] text-primary uppercase"
      >
        404
      </p>
      <h1
        class="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
      >
        {{ $t('landing.notFoundTitle') }}
      </h1>
      <p class="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        {{ $t('landing.notFoundDesc') }}
      </p>
      <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button as-child size="sm">
          <RouterLink to="/">
            <ArrowLeft data-icon="inline-start" class="size-3.5" />
            <span>{{ $t('landing.navHome') }}</span>
          </RouterLink>
        </Button>
        <Button as-child size="sm" variant="outline">
          <RouterLink to="/browser">
            {{ $t('landing.productBrowserName') }}
          </RouterLink>
        </Button>
        <Button as-child size="sm" variant="outline">
          <RouterLink to="/quiz">
            {{ $t('landing.productQuizName') }}
          </RouterLink>
        </Button>
      </div>
    </section>
  </MarketingLayout>
</template>

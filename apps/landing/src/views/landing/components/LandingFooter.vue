<script setup lang="ts">
import { RouterLink } from 'vue-router';

import { Button, Separator } from '@operon-core/shadcn-ui';

import { ExternalLink } from '@lucide/vue';

import { OPERON_PRODUCTS } from '#/data/products';
import { $t } from '#/locales';

defineOptions({ name: 'LandingFooter' });

const props = withDefaults(
  defineProps<{
    prioritizedOsLinks?: string;
  }>(),
  {
    prioritizedOsLinks: 'Windows · macOS · Linux',
  },
);

const emit = defineEmits<{
  openExternal: [url: 'docs' | 'github' | 'releases'];
}>();
</script>

<template>
  <Separator />

  <footer
    id="footer"
    data-section="footer"
    data-testid="landing-footer"
    class="w-full bg-muted/30"
  >
    <div
      class="mx-auto grid w-full max-w-7xl grid-cols-1 gap-8 px-4 py-10 text-ui-caption text-muted-foreground sm:grid-cols-3 sm:px-8 lg:px-10"
    >
      <div class="flex flex-col gap-2">
        <RouterLink
          to="/"
          class="w-fit text-sm font-semibold tracking-tight text-foreground"
        >
          Operon
        </RouterLink>
        <p class="max-w-xs leading-relaxed">
          {{ $t('landing.ecosystemFooterNote') }}
        </p>
      </div>

      <div class="flex flex-col gap-2">
        <span
          class="text-xs font-medium tracking-wider text-foreground uppercase"
        >
          {{ $t('landing.footerProductsHeading') }}
        </span>
        <ul class="flex flex-col gap-1.5">
          <li v-for="product in OPERON_PRODUCTS" :key="product.id">
            <RouterLink
              :to="product.routePath"
              class="transition-colors hover:text-foreground"
              :data-testid="`footer-product-${product.id}`"
            >
              {{ $t(product.i18n.nameKey) }}
            </RouterLink>
          </li>
        </ul>
      </div>

      <div class="flex flex-col gap-2">
        <span
          class="text-xs font-medium tracking-wider text-foreground uppercase"
        >
          {{ $t('landing.footerResourcesHeading') }}
        </span>
        <div class="flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            class="h-8 px-2"
            data-testid="footer-releases-btn"
            @click="emit('openExternal', 'releases')"
          >
            <span>{{ props.prioritizedOsLinks }}</span>
            <ExternalLink data-icon="inline-end" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            class="h-8 px-2"
            data-testid="footer-docs-btn"
            @click="emit('openExternal', 'docs')"
          >
            <span>{{ $t('landing.navDocs') }}</span>
            <ExternalLink data-icon="inline-end" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            class="h-8 px-2"
            data-testid="footer-github-btn"
            @click="emit('openExternal', 'github')"
          >
            <span>{{ $t('landing.navGithub') }}</span>
            <ExternalLink data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </div>
  </footer>
</template>

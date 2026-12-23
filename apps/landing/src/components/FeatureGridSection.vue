<script setup lang="ts">
import type { Component } from 'vue';

import { CardContent } from '@operon-core/shadcn-ui';

import ScrollReveal from './ScrollReveal.vue';
import SectionHeader from './SectionHeader.vue';
import SpotlightCard from './SpotlightCard.vue';

export interface FeatureGridItem {
  description: string;
  icon: Component;
  id: string;
  title: string;
}

defineOptions({ name: 'FeatureGridSection' });

const props = withDefaults(
  defineProps<{
    badge?: string;
    badgeVariant?: 'eyebrow' | 'outline';
    columns?: 2 | 3 | 4;
    corners?: boolean;
    id?: string;
    items: readonly FeatureGridItem[];
    muted?: boolean;
    subtitle?: string;
    testId: string;
    title: string;
  }>(),
  {
    badge: undefined,
    badgeVariant: 'eyebrow',
    columns: 3,
    corners: true,
    id: undefined,
    muted: false,
    subtitle: undefined,
  },
);

const gridClassMap: Record<2 | 3 | 4, string> = {
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-2 lg:grid-cols-3',
  4: 'md:grid-cols-2 lg:grid-cols-4',
};
</script>

<template>
  <section
    :id="props.id"
    :data-section="props.id"
    :data-testid="props.testId"
    class="w-full scroll-mt-20 border-b border-border/50 py-14 sm:py-20"
    :class="props.muted ? 'bg-muted/20' : 'bg-background'"
  >
    <div
      class="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 sm:px-8 lg:px-10"
    >
      <SectionHeader
        :badge="props.badge"
        :badge-variant="props.badgeVariant"
        :subtitle="props.subtitle"
        :title="props.title"
        :title-test-id="`${props.testId}-title`"
      />

      <div
        class="grid grid-cols-1 gap-4 sm:gap-5"
        :class="gridClassMap[props.columns]"
      >
        <ScrollReveal
          v-for="(item, idx) in props.items"
          :key="item.id"
          :delay-ms="idx * 50"
          class="h-full"
        >
          <div class="h-full" :class="props.corners && 'landing-bento-frame'">
            <template v-if="props.corners">
              <span
                aria-hidden="true"
                class="landing-bento-corner landing-bento-corner-tl"
              ></span>
              <span
                aria-hidden="true"
                class="landing-bento-corner landing-bento-corner-tr"
              ></span>
              <span
                aria-hidden="true"
                class="landing-bento-corner landing-bento-corner-bl"
              ></span>
              <span
                aria-hidden="true"
                class="landing-bento-corner landing-bento-corner-br"
              ></span>
            </template>

            <SpotlightCard
              :data-testid="`${props.testId}-item-${item.id}`"
              class="h-full gap-0 border-border/70 bg-card/85 p-0 transition-colors hover:border-primary/35"
            >
              <CardContent class="flex h-full flex-col gap-3 p-5 sm:p-6">
                <div
                  class="flex size-9 items-center justify-center rounded-lg border border-border/70 bg-muted/60 text-foreground"
                >
                  <component :is="item.icon" class="size-4" />
                </div>
                <h3
                  class="text-sm font-semibold tracking-tight text-foreground sm:text-base"
                >
                  {{ item.title }}
                </h3>
                <p
                  class="text-xs leading-relaxed text-muted-foreground sm:text-sm"
                >
                  {{ item.description }}
                </p>
              </CardContent>
            </SpotlightCard>
          </div>
        </ScrollReveal>
      </div>
    </div>
  </section>
</template>

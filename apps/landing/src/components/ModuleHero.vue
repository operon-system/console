<script setup lang="ts">
import type { Component } from 'vue';

import { Badge } from '@operon-core/shadcn-ui';

import SpotlightBeam from './SpotlightBeam.vue';

defineOptions({ name: 'ModuleHero' });

const props = withDefaults(
  defineProps<{
    badge: string;
    badgeIcon?: Component;
    badgeTestId?: string;
    pillars?: string[];
    pillarsTestId?: string;
    sectionTestId?: string;
    subtitle: string;
    subtitleTestId?: string;
    title: string;
    titleTestId?: string;
  }>(),
  {
    badgeIcon: undefined,
    badgeTestId: 'hero-badge',
    pillars: () => [],
    pillarsTestId: 'hero-pillars',
    sectionTestId: 'hero-section',
    subtitleTestId: 'hero-subtitle',
    titleTestId: 'hero-title',
  },
);
</script>

<template>
  <section
    id="hero"
    data-section="hero"
    :data-testid="props.sectionTestId"
    class="relative flex w-full flex-col items-center overflow-x-clip border-b border-border/50 bg-[radial-gradient(ellipse_75%_55%_at_50%_-5%,hsl(var(--primary)/0.10),transparent_70%)] px-4 py-12 sm:px-8 sm:py-16 lg:px-10 lg:py-20"
  >
    <div
      aria-hidden="true"
      class="landing-hero-grid pointer-events-none absolute inset-0 opacity-75"
    ></div>

    <SpotlightBeam class="-top-28 left-1/2 md:-top-20" />

    <div
      class="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12"
    >
      <div
        class="flex flex-col items-center gap-5 text-center lg:col-span-7 lg:items-start lg:text-left"
      >
        <Badge
          variant="outline"
          :data-testid="props.badgeTestId"
          class="gap-1.5 bg-background/80 backdrop-blur-sm"
        >
          <component
            :is="props.badgeIcon"
            v-if="props.badgeIcon"
            class="size-3.5 text-primary"
          />
          <span>{{ props.badge }}</span>
        </Badge>

        <h1
          :data-testid="props.titleTestId"
          class="bg-gradient-to-b from-foreground to-foreground/70 bg-clip-text text-3xl font-semibold tracking-tight text-transparent sm:text-5xl sm:leading-[1.1]"
        >
          {{ props.title }}
        </h1>

        <p
          :data-testid="props.subtitleTestId"
          class="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base"
        >
          {{ props.subtitle }}
        </p>

        <div
          v-if="$slots.actions"
          class="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start"
        >
          <slot name="actions"></slot>
        </div>

        <div
          v-if="props.pillars.length > 0"
          :data-testid="props.pillarsTestId"
          class="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs text-muted-foreground lg:justify-start"
        >
          <Badge
            v-for="pillar in props.pillars"
            :key="pillar"
            variant="secondary"
            class="font-normal"
          >
            {{ pillar }}
          </Badge>
        </div>
      </div>

      <div class="w-full lg:col-span-5">
        <slot name="visual"></slot>
      </div>
    </div>
  </section>
</template>

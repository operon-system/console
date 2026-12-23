<script setup lang="ts">
import type { Component } from 'vue';

import { RouterLink } from 'vue-router';

import { Badge, Button, CardContent, CardHeader } from '@operon-core/shadcn-ui';

import { ArrowRight, Check, ExternalLink } from '@lucide/vue';

import SpotlightCard from './SpotlightCard.vue';

defineOptions({ name: 'ProductCard' });

const props = defineProps<{
  ctaLabel: string;
  distributionLabel: string;
  externalLabel?: string;
  externalUrl?: string;
  icon: Component;
  name: string;
  pillars: string[];
  routePath: string;
  summary: string;
  tagline: string;
  testId: string;
}>();
</script>

<template>
  <SpotlightCard
    :data-testid="props.testId"
    class="group h-full justify-between gap-0 border-border/70 bg-card/90 p-0 transition-colors hover:border-primary/35"
  >
    <div>
      <CardHeader class="gap-3 p-6 pb-4">
        <div class="flex items-center justify-between gap-3">
          <div
            class="flex size-10 items-center justify-center rounded-xl border border-border/70 bg-muted/60 text-foreground"
          >
            <component :is="props.icon" class="size-5" />
          </div>
          <Badge variant="outline" class="font-mono text-[11px] font-normal">
            {{ props.distributionLabel }}
          </Badge>
        </div>

        <div class="flex flex-col gap-1">
          <h3 class="text-xl font-semibold tracking-tight text-foreground">
            {{ props.name }}
          </h3>
          <p class="text-xs font-medium text-muted-foreground">
            {{ props.tagline }}
          </p>
        </div>

        <p class="text-sm leading-relaxed text-muted-foreground">
          {{ props.summary }}
        </p>
      </CardHeader>

      <CardContent class="flex flex-col gap-4 px-6 pb-6">
        <slot name="preview"></slot>

        <ul class="flex flex-col gap-2 text-xs text-muted-foreground">
          <li
            v-for="pillar in props.pillars"
            :key="pillar"
            class="flex items-center gap-2"
          >
            <Check class="size-3.5 shrink-0 text-primary" />
            <span>{{ pillar }}</span>
          </li>
        </ul>
      </CardContent>
    </div>

    <div
      class="mt-auto flex flex-wrap items-center gap-2.5 border-t border-border/50 bg-muted/20 px-6 py-4"
    >
      <Button as-child size="sm">
        <RouterLink :to="props.routePath" :data-testid="`${props.testId}-cta`">
          <span>{{ props.ctaLabel }}</span>
          <ArrowRight data-icon="inline-end" class="size-3.5" />
        </RouterLink>
      </Button>

      <Button
        v-if="props.externalUrl && props.externalLabel"
        as-child
        size="sm"
        variant="ghost"
      >
        <a
          :href="props.externalUrl"
          target="_blank"
          rel="noopener noreferrer"
          :data-testid="`${props.testId}-external`"
        >
          <span>{{ props.externalLabel }}</span>
          <ExternalLink data-icon="inline-end" class="size-3.5" />
        </a>
      </Button>
    </div>
  </SpotlightCard>
</template>

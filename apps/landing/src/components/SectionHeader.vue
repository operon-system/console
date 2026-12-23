<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon/utils';

import { Badge } from '@operon-core/shadcn-ui';

import ScrollReveal from './ScrollReveal.vue';

defineOptions({ name: 'SectionHeader' });

const props = withDefaults(
  defineProps<{
    align?: 'center' | 'left';
    badge?: string;
    badgeVariant?: 'eyebrow' | 'outline';
    class?: HTMLAttributes['class'];
    subtitle?: string;
    title: string;
    titleTestId?: string;
  }>(),
  {
    align: 'center',
    badge: undefined,
    badgeVariant: 'eyebrow',
    class: undefined,
    subtitle: undefined,
    titleTestId: undefined,
  },
);
</script>

<template>
  <ScrollReveal
    :class="
      cn(
        'flex flex-col gap-2.5',
        props.align === 'center'
          ? 'mx-auto max-w-2xl items-center text-center'
          : 'max-w-2xl items-start text-left',
        props.class,
      )
    "
  >
    <template v-if="props.badge">
      <Badge
        v-if="props.badgeVariant === 'outline'"
        variant="outline"
        class="w-fit"
      >
        {{ props.badge }}
      </Badge>
      <p
        v-else
        class="text-xs font-medium tracking-[0.22em] text-primary uppercase"
      >
        {{ props.badge }}
      </p>
    </template>

    <h2
      :data-testid="props.titleTestId"
      class="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
    >
      {{ props.title }}
    </h2>

    <p
      v-if="props.subtitle"
      class="max-w-xl text-pretty text-sm leading-relaxed text-muted-foreground"
    >
      {{ props.subtitle }}
    </p>
  </ScrollReveal>
</template>

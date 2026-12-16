<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon/utils';

defineOptions({ name: 'Marquee' });

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    duration?: string;
    gap?: string;
    pauseOnHover?: boolean;
    repeat?: number;
    reverse?: boolean;
    vertical?: boolean;
  }>(),
  {
    class: undefined,
    duration: '36s',
    gap: '1rem',
    pauseOnHover: true,
    repeat: 3,
    reverse: false,
    vertical: false,
  },
);

const trackIndices = computed(() =>
  Array.from({ length: Math.max(1, props.repeat) }, (_, index) => index),
);
</script>

<template>
  <div
    :style="{
      '--marquee-duration': props.duration,
      '--marquee-gap': props.gap,
    }"
    :class="
      cn(
        'landing-marquee group flex overflow-hidden p-2 [gap:var(--marquee-gap)]',
        props.vertical ? 'flex-col' : 'flex-row',
        props.class,
      )
    "
  >
    <div
      v-for="idx in trackIndices"
      :key="idx"
      :aria-hidden="idx > 0 ? 'true' : undefined"
      :class="
        cn(
          'landing-marquee-track flex shrink-0 justify-around [gap:var(--marquee-gap)]',
          props.vertical
            ? 'landing-marquee-vertical flex-col'
            : 'landing-marquee-horizontal flex-row',
          props.reverse && 'landing-marquee-reverse',
          props.pauseOnHover && 'landing-marquee-pausable',
        )
      "
    >
      <slot></slot>
    </div>
  </div>
</template>

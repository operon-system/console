<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed, useTemplateRef } from 'vue';

import { cn } from '@operon/utils';

import { useSpotlightTarget } from '#/composables/useSpotlightPointer';

export type SpotlightGlowColor =
  | 'amber'
  | 'blue'
  | 'emerald'
  | 'neutral'
  | 'primary'
  | 'red';

defineOptions({ name: 'SpotlightCard' });

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    glowColor?: SpotlightGlowColor;
    outerGlow?: boolean;
  }>(),
  {
    class: undefined,
    glowColor: 'neutral',
    outerGlow: false,
  },
);

const GLOW_PRESETS: Record<
  SpotlightGlowColor,
  { base: number; sat: number; spread: number }
> = {
  amber: { base: 0, sat: 0, spread: 0 },
  blue: { base: 0, sat: 0, spread: 0 },
  emerald: { base: 0, sat: 0, spread: 0 },
  neutral: { base: 0, sat: 0, spread: 0 },
  primary: { base: 0, sat: 0, spread: 0 },
  red: { base: 0, sat: 0, spread: 0 },
};

const cardRef = useTemplateRef<HTMLElement>('cardRef');
useSpotlightTarget(cardRef);

const glowVars = computed(() => {
  const preset = GLOW_PRESETS[props.glowColor];
  return {
    '--spot-base': String(preset.base),
    '--spot-sat': String(preset.sat),
    '--spot-spread': String(preset.spread),
  };
});
</script>

<template>
  <div
    ref="cardRef"
    data-slot="card"
    data-glow="true"
    :style="glowVars"
    :class="
      cn(
        'landing-spotlight-card relative flex flex-col gap-6 rounded-xl border bg-card py-6 text-card-foreground shadow-sm',
        props.class,
      )
    "
  >
    <div
      v-if="props.outerGlow"
      aria-hidden="true"
      data-glow="true"
      class="landing-spotlight-outer"
    ></div>
    <slot></slot>
  </div>
</template>

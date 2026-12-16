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
    glowColor: 'primary',
    outerGlow: false,
  },
);

const GLOW_PRESETS: Record<
  SpotlightGlowColor,
  { base: number; sat: number; spread: number }
> = {
  amber: { base: 36, sat: 90, spread: 40 },
  blue: { base: 215, sat: 90, spread: 60 },
  emerald: { base: 152, sat: 80, spread: 45 },
  neutral: { base: 220, sat: 12, spread: 0 },
  primary: { base: 220, sat: 75, spread: 90 },
  red: { base: 0, sat: 84, spread: 35 },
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

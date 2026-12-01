<script setup lang="ts">
import type { Component } from 'vue';

import { cn } from '@operon-core/shared/utils';

export type MetricCardTone =
  | 'amber'
  | 'emerald'
  | 'neutral'
  | 'primary'
  | 'rose'
  | 'sky';

export interface MetricCardProps {
  active?: boolean;
  icon?: Component;
  iconClass?: string;
  interactive?: boolean;
  label: string;
  subtext?: string;
  tone?: MetricCardTone;
  value: number | string;
}

defineOptions({ name: 'MetricCard' });

const props = withDefaults(defineProps<MetricCardProps>(), {
  active: false,
  icon: undefined,
  iconClass: undefined,
  interactive: false,
  subtext: undefined,
  tone: 'primary',
});

const ACTIVE_TONES: Record<MetricCardTone, string> = {
  amber: 'border-amber-500/40 shadow-2xs after:bg-amber-500',
  emerald: 'border-emerald-500/40 shadow-2xs after:bg-emerald-500',
  neutral: 'border-foreground/25 shadow-2xs after:bg-primary',
  primary: 'border-primary/40 shadow-2xs after:bg-primary',
  rose: 'border-rose-500/40 shadow-2xs after:bg-rose-500',
  sky: 'border-sky-500/40 shadow-2xs after:bg-sky-500',
};
</script>

<template>
  <component
    :is="props.interactive ? 'button' : 'div'"
    :type="props.interactive ? 'button' : undefined"
    :aria-pressed="props.interactive ? props.active : undefined"
    data-slot="metric-card"
    :class="
      cn(
        'relative flex w-full flex-col justify-between gap-2 overflow-hidden rounded-xl border bg-card px-4 py-3 text-left text-card-foreground shadow-none transition-colors',
        props.interactive &&
          'cursor-pointer hover:border-border hover:bg-accent/20 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        props.active
          ? [
              'after:absolute after:inset-x-0 after:bottom-0 after:h-0.5',
              ACTIVE_TONES[props.tone],
            ]
          : 'border-border/70',
      )
    "
  >
    <div class="flex items-center justify-between gap-2">
      <span class="truncate text-xs font-medium text-muted-foreground">
        {{ props.label }}
      </span>
      <slot name="icon">
        <component
          :is="props.icon"
          v-if="props.icon"
          :class="
            cn(
              'size-3.5 shrink-0',
              props.active && !props.iconClass
                ? 'text-primary'
                : 'text-muted-foreground',
              props.iconClass,
            )
          "
        />
      </slot>
    </div>

    <div class="flex items-baseline justify-between gap-2">
      <slot name="value">
        <span
          class="truncate font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums"
        >
          {{ props.value }}
        </span>
      </slot>
      <slot name="trailing">
        <span
          v-if="props.subtext !== undefined"
          class="shrink-0 font-mono text-ui-caption whitespace-nowrap text-muted-foreground tabular-nums"
        >
          {{ props.subtext }}
        </span>
      </slot>
    </div>
  </component>
</template>

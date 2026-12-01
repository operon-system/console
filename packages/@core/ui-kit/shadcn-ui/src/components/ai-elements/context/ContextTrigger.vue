<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Button } from '../../../ui/button';
import { HoverCardTrigger } from '../../../ui/hover-card';
import { useContextValue } from './context';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();

const { maxTokens, usedTokens } = useContextValue();

const percentage = computed(() => {
  if (!maxTokens.value) return 0;
  return Math.min(100, (usedTokens.value / maxTokens.value) * 100);
});

const formattedPercent = computed(() => `${percentage.value.toFixed(1)}%`);
</script>

<template>
  <HoverCardTrigger as-child>
    <Button
      type="button"
      variant="ghost"
      size="sm"
      :class="cn('h-7 gap-1.5 px-2 text-xs text-muted-foreground', props.class)"
    >
      <slot>
        <svg aria-hidden="true" class="size-4" viewBox="0 0 24 24" fill="none">
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            stroke-opacity="0.2"
            stroke-width="2.5"
          />
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-width="2.5"
            :stroke-dasharray="56.55"
            :stroke-dashoffset="56.55 * (1 - percentage / 100)"
            transform="rotate(-90 12 12)"
          />
        </svg>
        <span class="font-mono tabular-nums">{{ formattedPercent }}</span>
      </slot>
    </Button>
  </HoverCardTrigger>
</template>

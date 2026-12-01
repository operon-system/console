<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Progress } from '../../../ui/progress';
import { formatTokenCount, useContextValue } from './context';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();

const { maxTokens, usedTokens } = useContextValue();

const percentage = computed(() =>
  maxTokens.value
    ? Math.min(100, (usedTokens.value / maxTokens.value) * 100)
    : 0,
);
</script>

<template>
  <div :class="cn('flex flex-col gap-2 p-3', props.class)">
    <div class="flex items-center justify-between text-xs">
      <span class="font-mono font-medium tabular-nums">
        {{ percentage.toFixed(1) }}%
      </span>
      <span class="font-mono text-muted-foreground tabular-nums">
        {{ formatTokenCount(usedTokens) }} / {{ formatTokenCount(maxTokens) }}
      </span>
    </div>
    <Progress :model-value="percentage" class="h-1.5" />
  </div>
</template>

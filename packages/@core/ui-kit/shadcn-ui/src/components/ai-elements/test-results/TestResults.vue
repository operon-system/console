<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import type { TestResultsSummaryData } from './context';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { provideTestResults } from './context';

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    summary?: TestResultsSummaryData;
  }>(),
  {
    summary: () => ({
      duration: 0,
      failed: 0,
      passed: 0,
      skipped: 0,
      total: 0,
    }),
  },
);

provideTestResults({
  summary: computed(() => props.summary),
});
</script>

<template>
  <div
    data-slot="test-results"
    :class="
      cn(
        'bg-card text-card-foreground flex flex-col rounded-lg border shadow-xs',
        props.class,
      )
    "
  >
    <slot></slot>
  </div>
</template>

<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { useTestResults } from './context';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();

const { summary } = useTestResults();

const segments = computed(() => {
  const total = summary.value.total > 0 ? summary.value.total : 0;
  if (total === 0) {
    return { failedPct: 0, passedPct: 0, skippedPct: 0 };
  }
  return {
    failedPct: (summary.value.failed / total) * 100,
    passedPct: (summary.value.passed / total) * 100,
    skippedPct: (summary.value.skipped / total) * 100,
  };
});
</script>

<template>
  <div
    data-slot="test-results-progress"
    :class="
      cn('bg-muted flex h-2 w-full overflow-hidden rounded-full', props.class)
    "
  >
    <div
      v-if="segments.passedPct > 0"
      class="bg-emerald-500 h-full transition-all"
      :style="{ width: `${segments.passedPct}%` }"
    ></div>
    <div
      v-if="segments.failedPct > 0"
      class="bg-destructive h-full transition-all"
      :style="{ width: `${segments.failedPct}%` }"
    ></div>
    <div
      v-if="segments.skippedPct > 0"
      class="bg-amber-500 h-full transition-all"
      :style="{ width: `${segments.skippedPct}%` }"
    ></div>
  </div>
</template>

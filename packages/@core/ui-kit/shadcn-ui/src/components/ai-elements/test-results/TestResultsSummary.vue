<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Badge } from '../../../ui/badge';
import { useTestResults } from './context';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();

const { summary } = useTestResults();
</script>

<template>
  <div
    data-slot="test-results-summary"
    :class="cn('flex flex-wrap items-center gap-1.5 text-xs', props.class)"
  >
    <Badge variant="secondary" class="bg-success/15 text-success tabular-nums">
      {{ summary.passed }} passed
    </Badge>
    <Badge v-if="summary.failed > 0" variant="destructive" class="tabular-nums">
      {{ summary.failed }} failed
    </Badge>
    <Badge
      v-if="summary.skipped > 0"
      variant="secondary"
      class="bg-warning/15 text-warning tabular-nums"
    >
      {{ summary.skipped }} skipped
    </Badge>
  </div>
</template>

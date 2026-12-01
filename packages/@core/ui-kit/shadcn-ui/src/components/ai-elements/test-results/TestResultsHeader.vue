<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <div
    data-slot="test-results-header"
    :class="
      cn(
        'flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3',
        props.class,
      )
    "
  >
    <slot></slot>
  </div>
</template>

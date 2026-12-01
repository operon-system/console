<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { ChevronDownIcon } from '@lucide/vue';

interface QueueSectionLabelProps {
  count?: number;
  label: string;
  class?: HTMLAttributes['class'];
}

const props = defineProps<QueueSectionLabelProps>();
</script>

<template>
  <span :class="cn('flex items-center gap-2', props.class)">
    <ChevronDownIcon
      class="group-data-[state=closed]:-rotate-90 size-4 transition-transform"
    />
    <slot name="icon"></slot>
    <span>
      {{ props.count }}
      {{ props.label }}
    </span>
  </span>
</template>

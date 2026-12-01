<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { BrainCircuit, ChevronDown } from '@lucide/vue';

import { CollapsibleTrigger } from '../../../ui/collapsible';
import { Shimmer } from '../../shimmer';
import { useReasoningContext } from './context';

const props = defineProps<{
  class?: HTMLAttributes['class'];
  label?: string;
}>();

const { duration, isStreaming } = useReasoningContext();

const triggerLabel = computed(() => {
  if (props.label) return props.label;
  if (isStreaming.value) return 'Thinking...';
  if (duration.value !== undefined) {
    return `Thought for ${duration.value}s`;
  }
  return 'Thought process';
});
</script>

<template>
  <CollapsibleTrigger
    :class="
      cn(
        'flex w-fit items-center gap-2 rounded-md py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
        props.class,
      )
    "
  >
    <BrainCircuit class="size-3.5 shrink-0" />
    <Shimmer v-if="isStreaming" as="span" :duration="1.5">
      {{ triggerLabel }}
    </Shimmer>
    <span v-else>{{ triggerLabel }}</span>
    <ChevronDown
      class="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-180"
    />
  </CollapsibleTrigger>
</template>

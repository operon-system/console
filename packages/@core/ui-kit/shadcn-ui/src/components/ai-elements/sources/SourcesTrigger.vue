<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { ChevronDownIcon } from '@lucide/vue';

import { CollapsibleTrigger } from '../../../ui/collapsible';

const props = defineProps<{
  count: number;
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <CollapsibleTrigger :class="cn('flex items-center gap-2', props.class)">
    <slot>
      <p class="font-medium">Used {{ props.count }} sources</p>
      <ChevronDownIcon class="size-4 shrink-0" />
    </slot>
  </CollapsibleTrigger>
</template>

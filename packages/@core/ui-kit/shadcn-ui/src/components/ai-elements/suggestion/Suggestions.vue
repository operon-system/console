<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { ScrollArea, ScrollBar } from '../../../ui/scroll-area';

interface SuggestionsProps {
  class?: HTMLAttributes['class'];
}

const props = defineProps<SuggestionsProps>();
</script>

<template>
  <ScrollArea class="w-full overflow-x-auto whitespace-nowrap" v-bind="$attrs">
    <div :class="cn('flex w-max flex-nowrap items-center gap-2', props.class)">
      <slot></slot>
    </div>
    <ScrollBar class="hidden" orientation="horizontal" />
  </ScrollArea>
</template>

<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { ScrollArea } from '../../../ui/scroll-area';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <ScrollArea :class="cn('-mb-1 mt-2 w-full', props.class)" v-bind="$attrs">
    <div class="max-h-[420px] pr-1">
      <ul class="flex min-w-0 flex-col gap-0.5">
        <slot></slot>
      </ul>
    </div>
  </ScrollArea>
</template>

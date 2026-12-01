<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

const props = withDefaults(
  defineProps<{
    label: string;
    description?: string;
    status?: 'active' | 'complete' | 'pending';
    class?: HTMLAttributes['class'];
  }>(),
  {
    status: 'complete',
    description: undefined,
  },
);

const statusStyles = {
  complete: 'text-muted-foreground',
  active: 'text-foreground',
  pending: 'text-muted-foreground/50',
};
</script>

<template>
  <div
    :class="
      cn(
        'flex gap-2 text-sm',
        statusStyles[props.status],
        'fade-in-0 slide-in-from-top-2 animate-in',
        props.class,
      )
    "
    v-bind="$attrs"
  >
    <div class="relative mt-0.5">
      <slot name="icon"></slot>
      <div class="-mx-px absolute top-7 bottom-0 left-1/2 w-px bg-border"></div>
    </div>
    <div class="flex flex-1 flex-col gap-2">
      <div>{{ props.label }}</div>
      <div v-if="props.description" class="text-muted-foreground text-xs">
        {{ props.description }}
      </div>
      <slot></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Collapsible } from '../../../ui/collapsible';

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    defaultOpen?: boolean;
    open?: boolean;
  }>(),
  {
    defaultOpen: false,
    open: undefined,
  },
);

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();
</script>

<template>
  <Collapsible
    :default-open="defaultOpen"
    :open="open"
    :class="
      cn(
        'group w-full overflow-hidden rounded-lg border border-border/70 bg-card text-card-foreground',
        props.class,
      )
    "
    @update:open="emit('update:open', $event)"
  >
    <slot></slot>
  </Collapsible>
</template>

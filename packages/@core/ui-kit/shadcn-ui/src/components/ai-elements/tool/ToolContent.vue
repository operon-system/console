<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { CollapsibleContent } from '../../../ui/collapsible';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <CollapsibleContent
    :class="
      cn(
        'flex flex-col gap-3 border-t border-border/60 p-3 text-popover-foreground outline-none',
        props.class,
      )
    "
  >
    <slot></slot>
  </CollapsibleContent>
</template>

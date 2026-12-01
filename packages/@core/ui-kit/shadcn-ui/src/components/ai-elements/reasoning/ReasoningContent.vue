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
        'border-l-2 border-border/70 pl-3 text-xs leading-relaxed text-muted-foreground outline-none',
        props.class,
      )
    "
  >
    <slot></slot>
  </CollapsibleContent>
</template>

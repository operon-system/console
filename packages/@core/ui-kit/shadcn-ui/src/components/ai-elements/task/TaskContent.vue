<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { CollapsibleContent } from '../../../ui/collapsible';

interface TaskContentProps {
  class?: HTMLAttributes['class'];
}

const props = defineProps<TaskContentProps>();
</script>

<template>
  <CollapsibleContent
    :class="
      cn(
        'data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2 text-popover-foreground outline-none data-[state=closed]:animate-out data-[state=open]:animate-in',
        props.class,
      )
    "
    v-bind="$attrs"
  >
    <div class="mt-2 flex flex-col gap-2">
      <slot></slot>
    </div>
  </CollapsibleContent>
</template>

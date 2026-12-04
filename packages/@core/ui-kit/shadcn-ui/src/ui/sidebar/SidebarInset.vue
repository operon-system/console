<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
  inset?: boolean;
}>();
</script>

<template>
  <div
    data-slot="sidebar-inset"
    :class="
      cn(
        'relative flex min-h-0 min-w-0 flex-1 flex-col bg-background [contain:layout_style] in-data-[sidebar-resizing=true]:pointer-events-none',
        inset &&
          'peer-data-[variant=inset]:my-2 peer-data-[variant=inset]:mr-2 peer-data-[variant=inset]:ml-0 peer-data-[variant=inset]:peer-data-[collapsible=offcanvas]:ml-2 peer-data-[variant=inset]:overflow-hidden peer-data-[variant=inset]:rounded-xl peer-data-[variant=inset]:border peer-data-[variant=inset]:border-border peer-data-[variant=inset]:shadow-sm',
        props.class,
      )
    "
  >
    <slot></slot>
  </div>
</template>

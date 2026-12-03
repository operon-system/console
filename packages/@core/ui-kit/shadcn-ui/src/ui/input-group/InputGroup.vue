<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <div
    data-slot="input-group"
    role="group"
    :class="
      cn(
        'group/input-group border-input dark:bg-input/30 relative flex w-full items-center rounded-md border shadow-xs transition-[color,box-shadow] outline-none',
        'h-9 min-w-0 has-[>textarea]:h-auto',

        // Variants based on alignment (ignore absolute-positioned addons and keep zero specificity via @layer components so caller pl-*/pr-* wins).
        'has-[>[data-align=block-start]]:h-auto has-[>[data-align=block-start]]:flex-col has-[>[data-align=block-start]]:[&>input]:pb-3',
        'has-[>[data-align=block-end]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-align=block-end]]:[&>input]:pt-3',

        // Focus state.
        'has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50 has-[[data-slot=input-group-control]:focus-visible]:ring-3',

        // Error state.
        'has-[[data-slot][aria-invalid=true]]:ring-destructive/20 has-[[data-slot][aria-invalid=true]]:border-destructive dark:has-[[data-slot][aria-invalid=true]]:ring-destructive/40',

        props.class,
      )
    "
  >
    <slot></slot>
  </div>
</template>

<style>
@layer components {
  [data-slot='input-group']:has(
      > [data-slot='input-group-addon'][data-align='inline-start']:not(
          .absolute
        )
    )
    > [data-slot='input-group-control'] {
    padding-left: 0.5rem;
  }

  [data-slot='input-group']:has(
      > [data-slot='input-group-addon'][data-align='inline-end']:not(.absolute)
    )
    > [data-slot='input-group-control'] {
    padding-right: 0.5rem;
  }
}
</style>

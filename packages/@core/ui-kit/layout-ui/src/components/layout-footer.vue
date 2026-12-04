<script setup lang="ts">
import type { CSSProperties } from 'vue';

import { computed } from 'vue';

interface Props {
  /**
   * Whether footer stays pinned below scroll area.
   */
  fixed?: boolean;
  /**
   * Footer height in pixels.
   */
  height: number;
  /**
   * Whether visible.
   */
  show?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  fixed: false,
  show: true,
});

const style = computed((): CSSProperties => {
  return {
    height: `${props.height}px`,
  };
});
</script>

<template>
  <footer
    v-if="show"
    data-layout-region="footer"
    :style="style"
    class="flex w-full shrink-0 items-center justify-center border-t border-border/60 bg-background-deep text-xs text-muted-foreground"
  >
    <slot></slot>
  </footer>
</template>

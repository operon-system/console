<script setup lang="ts">
import type { CSSProperties } from 'vue';

import { computed } from 'vue';

interface Props {
  /**
   * Tabbar height in pixels.
   */
  height: number;
}

const props = withDefaults(defineProps<Props>(), {});

const style = computed((): CSSProperties => {
  return {
    height: `${props.height}px`,
  };
});
</script>

<template>
  <section
    data-layout-region="tabbar"
    :style="style"
    class="flex w-full shrink-0 border-b border-border bg-background transition-colors [contain:layout_style]"
  >
    <slot></slot>
  </section>
</template>

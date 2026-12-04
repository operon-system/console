<script setup lang="ts">
import type { CSSProperties } from 'vue';

import { computed } from 'vue';

import { Menu } from '@operon-core/icons';
import { OperonIconButton } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

interface Props {
  /**
   * Show bottom border divider on header.
   */
  bordered?: boolean;
  /**
   * Height in pixels.
   */
  height: number;
  /**
   * Whether on mobile viewport.
   */
  isMobile?: boolean;
  /**
   * Whether visible.
   */
  show?: boolean;
  /**
   * Show sidebar toggle icon button on left.
   */
  showToggleButton?: boolean;
  /**
   * Theme class applied to header surface.
   */
  theme?: string;
}

const props = withDefaults(defineProps<Props>(), {
  bordered: true,
  isMobile: false,
  show: true,
  showToggleButton: true,
  theme: 'light',
});

const emit = defineEmits<{ toggleSidebar: [] }>();

const style = computed((): CSSProperties => {
  return {
    height: `${props.height}px`,
    minHeight: `${props.height}px`,
  };
});
</script>

<template>
  <header
    v-if="show"
    data-layout-region="header"
    :class="
      cn(
        theme,
        'flex w-full shrink-0 items-center gap-2 bg-header transition-colors duration-200 [contain:layout_style]',
        bordered && 'border-b border-border',
        isMobile ? 'px-2' : 'px-3',
      )
    "
    :style="style"
  >
    <OperonIconButton
      v-if="showToggleButton"
      class="my-0 mr-1 rounded-md"
      @click="emit('toggleSidebar')"
    >
      <Menu class="size-4" />
    </OperonIconButton>

    <slot></slot>
  </header>
</template>

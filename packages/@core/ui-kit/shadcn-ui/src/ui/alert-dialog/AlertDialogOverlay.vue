<script setup lang="ts">
import { useScrollLock } from '@operon-core/composables';
import { cn } from '@operon-core/shared/utils';

const props = withDefaults(
  defineProps<{
    class?: any;
    overlayBlur?: number;
    position?: 'absolute' | 'fixed';
    zIndex?: number;
  }>(),
  {
    position: 'fixed',
  },
);

// Controlled via v-if; useScrollLock unlocks scroll automatically on unmount
useScrollLock();
</script>

<template>
  <div
    data-slot="alert-dialog-overlay"
    :style="{
      ...(zIndex !== undefined ? { zIndex } : {}),
      position,
      backdropFilter:
        overlayBlur && overlayBlur > 0 ? `blur(${overlayBlur}px)` : 'none',
    }"
    :class="cn('bg-overlay fixed inset-0 z-50', props.class)"
  ></div>
</template>

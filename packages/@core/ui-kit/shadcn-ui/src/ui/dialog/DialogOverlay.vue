<script setup lang="ts">
import { inject } from 'vue';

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

useScrollLock();
const dismissableModalId = inject('DISMISSABLE_MODAL_ID', undefined);
</script>

<template>
  <div
    data-slot="dialog-overlay"
    :data-dismissable-modal="dismissableModalId"
    :style="{
      ...(zIndex !== undefined ? { zIndex } : {}),
      position,
      backdropFilter:
        overlayBlur && overlayBlur > 0 ? `blur(${overlayBlur}px)` : 'none',
    }"
    :class="cn('bg-overlay fixed inset-0 z-50', props.class)"
  ></div>
</template>

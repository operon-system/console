<script setup lang="ts">
import { useTemplateRef } from 'vue';

import { useElementSize } from '@vueuse/core';

import DesktopTitlebar from './desktop-titlebar.vue';

const viewport = useTemplateRef<HTMLElement>('viewport');
const { height } = useElementSize(viewport);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col overflow-hidden bg-background">
    <DesktopTitlebar />
    <div
      ref="viewport"
      data-layout-region="desktop-viewport"
      class="relative min-h-0 flex-1 overflow-hidden"
      :style="{ '--operon-viewport-height': `${height}px` }"
    >
      <slot></slot>
    </div>
  </div>
</template>

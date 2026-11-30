<script setup lang="ts">
import type { SplitterPanelEmits, SplitterPanelProps } from 'reka-ui';

import type { Ref } from 'vue';

import { SplitterPanel, useForwardExpose, useForwardPropsEmits } from 'reka-ui';

interface SplitterPanelExpose {
  collapse: () => void;
  expand: () => void;
  getSize: () => number;
  resize: (size: number) => void;
}

const props = defineProps<SplitterPanelProps>();
const emits = defineEmits<SplitterPanelEmits>();

const forwarded = useForwardPropsEmits(props, emits);
const { forwardRef, currentRef } = useForwardExpose();

const panelRef = currentRef as unknown as Ref<SplitterPanelExpose | undefined>;

defineExpose({
  collapse: () => panelRef.value?.collapse(),
  expand: () => panelRef.value?.expand(),
  getSize: () => panelRef.value?.getSize(),
  resize: (size: number) => panelRef.value?.resize(size),
});
</script>

<template>
  <SplitterPanel
    :ref="forwardRef"
    v-slot="slotProps"
    data-slot="resizable-panel"
    v-bind="forwarded"
  >
    <slot v-bind="slotProps"></slot>
  </SplitterPanel>
</template>

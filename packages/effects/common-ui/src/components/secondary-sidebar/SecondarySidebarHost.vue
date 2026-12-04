<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';

import { ELEMENT_ID_SECONDARY_SIDEBAR_SLOT } from '@operon/constants';

import { getSecondarySidebarBridge } from './bridge';

defineOptions({ name: 'SecondarySidebarHost' });

const emit = defineEmits<{
  contentChange: [hasContent: boolean];
}>();

const bridge = getSecondarySidebarBridge();
const hostRef = ref<HTMLElement | null>(null);
let observer: MutationObserver | null = null;

function syncContentPresence() {
  const hasContent = Boolean(
    hostRef.value && hostRef.value.children.length > 0,
  );
  emit('contentChange', hasContent);
}

onMounted(() => {
  bridge.targetMounted.value = true;
  syncContentPresence();
  if (hostRef.value && typeof MutationObserver !== 'undefined') {
    observer = new MutationObserver(() => syncContentPresence());
    observer.observe(hostRef.value, { childList: true });
  }
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
  bridge.targetMounted.value = false;
  emit('contentChange', false);
});
</script>

<template>
  <div
    :id="ELEMENT_ID_SECONDARY_SIDEBAR_SLOT"
    ref="hostRef"
    data-layout-region="workbench-auxiliary-screen-slot"
    class="flex flex-col empty:hidden"
  ></div>
</template>

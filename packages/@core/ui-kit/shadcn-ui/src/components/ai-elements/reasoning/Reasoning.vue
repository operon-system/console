<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed, provide, ref, watch } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Collapsible } from '../../../ui/collapsible';
import { ReasoningKey } from './context';

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    defaultOpen?: boolean;
    duration?: number;
    isStreaming?: boolean;
    open?: boolean;
  }>(),
  {
    defaultOpen: true,
    duration: undefined,
    isStreaming: false,
    open: undefined,
  },
);

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const internalOpen = ref(props.defaultOpen);
const startedAt = ref<null | number>(null);
const measuredDuration = ref<number | undefined>(props.duration);
const autoCollapsedOnce = ref(false);

const isOpen = computed({
  get: () => props.open ?? internalOpen.value,
  set: (val: boolean) => {
    internalOpen.value = val;
    emit('update:open', val);
  },
});

watch(
  () => props.isStreaming,
  (streaming, wasStreaming) => {
    if (streaming && !wasStreaming) {
      startedAt.value = Date.now();
      isOpen.value = true;
    } else if (!streaming && wasStreaming) {
      if (startedAt.value !== null && props.duration === undefined) {
        measuredDuration.value = Math.max(
          1,
          Math.ceil((Date.now() - startedAt.value) / 1000),
        );
      }
      if (!autoCollapsedOnce.value) {
        autoCollapsedOnce.value = true;
        isOpen.value = false;
      }
    }
  },
  { immediate: true },
);

const resolvedDuration = computed(
  () => props.duration ?? measuredDuration.value,
);

function toggle() {
  isOpen.value = !isOpen.value;
}

provide(ReasoningKey, {
  duration: resolvedDuration,
  isOpen,
  isStreaming: computed(() => props.isStreaming),
  toggle,
});
</script>

<template>
  <Collapsible
    :open="isOpen"
    :class="cn('group not-prose flex w-full flex-col gap-1.5', props.class)"
    @update:open="isOpen = $event"
  >
    <slot></slot>
  </Collapsible>
</template>

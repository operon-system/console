<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed, provide, ref } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Collapsible } from '../../../ui/collapsible';

interface TaskProps {
  defaultOpen?: boolean;
  open?: boolean;
  class?: HTMLAttributes['class'];
}

const props = withDefaults(defineProps<TaskProps>(), {
  defaultOpen: true,
  open: undefined,
});

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const internalOpen = ref(props.defaultOpen);
const isOpen = computed({
  get: () => props.open ?? internalOpen.value,
  set: (val: boolean) => {
    internalOpen.value = val;
    emit('update:open', val);
  },
});

function toggleOpen() {
  isOpen.value = !isOpen.value;
}

provide('isOpen', isOpen);
provide('toggle', toggleOpen);
</script>

<template>
  <Collapsible
    :open="isOpen"
    :class="cn(props.class)"
    as-child
    v-bind="$attrs"
    @update:open="isOpen = $event"
  >
    <slot :is-open="isOpen" :toggle="toggleOpen"></slot>
  </Collapsible>
</template>

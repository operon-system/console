<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { useConfirmationContext } from './context';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();

const { state } = useConfirmationContext();
</script>

<template>
  <div
    v-if="state === 'approval-requested'"
    :class="cn('flex items-center justify-end gap-2 self-end', props.class)"
  >
    <slot></slot>
  </div>
</template>

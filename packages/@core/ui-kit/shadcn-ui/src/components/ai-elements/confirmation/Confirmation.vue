<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import type { AiToolApproval, AiToolState } from '../types';

import { provide, toRef } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Alert } from '../../../ui/alert';
import { ConfirmationKey } from './context';

const props = defineProps<{
  approval?: AiToolApproval;
  class?: HTMLAttributes['class'];
  state: AiToolState;
}>();

provide(ConfirmationKey, {
  approval: toRef(props, 'approval'),
  state: toRef(props, 'state'),
});
</script>

<template>
  <Alert
    v-if="
      approval &&
      state !== 'input-streaming' &&
      state !== 'input-available' &&
      state !== 'awaiting-input'
    "
    :class="cn('flex flex-col gap-2.5', props.class)"
  >
    <slot></slot>
  </Alert>
</template>

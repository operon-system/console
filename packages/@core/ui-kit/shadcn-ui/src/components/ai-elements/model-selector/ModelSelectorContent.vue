<script setup lang="ts">
import type { AcceptableValue } from 'reka-ui';

import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Command } from '../../../ui/command';
import { DialogContent, DialogTitle } from '../../../ui/dialog';

interface Props {
  title?: string;
  class?: HTMLAttributes['class'];
}

const props = withDefaults(defineProps<Props>(), {
  title: 'Model Selector',
});
const value = defineModel<AcceptableValue | AcceptableValue[]>();
</script>

<template>
  <DialogContent :class="cn('p-0', props.class)" v-bind="$attrs">
    <DialogTitle class="sr-only">
      {{ props.title }}
    </DialogTitle>
    <Command
      v-model="value"
      class="**:data-[slot=command-input-wrapper]:h-auto"
    >
      <slot></slot>
    </Command>
  </DialogContent>
</template>

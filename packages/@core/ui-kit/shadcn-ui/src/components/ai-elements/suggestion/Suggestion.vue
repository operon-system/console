<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Button } from '../../../ui/button';

interface SuggestionProps {
  suggestion: string;
  class?: HTMLAttributes['class'];
  variant?:
    | 'default'
    | 'destructive'
    | 'ghost'
    | 'link'
    | 'outline'
    | 'secondary';
  size?: 'default' | 'icon' | 'lg' | 'sm';
}

const props = withDefaults(defineProps<SuggestionProps>(), {
  variant: 'outline',
  size: 'sm',
});

const emit = defineEmits<{
  (e: 'click', suggestion: string): void;
}>();

function handleClick() {
  emit('click', props.suggestion);
}
</script>

<template>
  <Button
    :class="cn('cursor-pointer rounded-full px-4', props.class)"
    :size="props.size"
    type="button"
    :variant="props.variant"
    v-bind="$attrs"
    @click="handleClick"
  >
    <slot>{{ props.suggestion }}</slot>
  </Button>
</template>

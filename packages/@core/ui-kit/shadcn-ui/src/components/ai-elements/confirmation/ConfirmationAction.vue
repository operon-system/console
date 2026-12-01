<script setup lang="ts">
import type { ButtonVariants } from '../../../ui/button';

import { Button } from '../../../ui/button';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    size?: ButtonVariants['size'];
    variant?: ButtonVariants['variant'];
  }>(),
  {
    disabled: false,
    size: 'sm',
    variant: 'default',
  },
);

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();
</script>

<template>
  <Button
    type="button"
    :disabled="disabled"
    :size="size"
    :variant="variant"
    @click="emit('click', $event)"
  >
    <slot></slot>
  </Button>
</template>

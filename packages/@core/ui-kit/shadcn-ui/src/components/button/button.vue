<script setup lang="ts">
import type { OperonButtonProps } from './button';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Primitive } from 'reka-ui';

import { buttonVariants } from '../../ui';
import { Spinner } from '../../ui/spinner';

interface Props extends OperonButtonProps {}

const props = withDefaults(defineProps<Props>(), {
  as: 'button',
  class: '',
  disabled: false,
  loading: false,
  size: 'default',
  variant: 'default',
});

const isDisabled = computed(() => {
  return props.disabled || props.loading;
});
</script>

<template>
  <Primitive
    :as="as"
    :as-child="asChild"
    :class="cn(buttonVariants({ variant, size }), props.class)"
    :disabled="isDisabled"
  >
    <Spinner v-if="loading" data-icon="inline-start" />
    <slot></slot>
  </Primitive>
</template>

<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

interface Props extends /* @vue-ignore */ HTMLAttributes {
  class?: HTMLAttributes['class'];
}

const props = defineProps<Props>();
</script>

<template>
  <p
    :class="
      cn('font-medium text-red-700 text-sm dark:text-red-400', props.class)
    "
    v-bind="$attrs"
  >
    <slot></slot>
  </p>
</template>

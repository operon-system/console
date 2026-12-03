<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <h3
    data-slot="card-title"
    :class="cn('leading-snug font-semibold', props.class)"
  >
    <slot></slot>
  </h3>
</template>

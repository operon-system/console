<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { AlertDescription } from '../../../ui/alert';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <AlertDescription :class="cn('text-sm', props.class)">
    <slot></slot>
  </AlertDescription>
</template>

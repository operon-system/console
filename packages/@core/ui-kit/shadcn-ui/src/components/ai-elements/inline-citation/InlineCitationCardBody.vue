<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { HoverCardContent } from '../../../ui/hover-card';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <HoverCardContent :class="cn('relative w-80 p-0', props.class)">
    <slot></slot>
  </HoverCardContent>
</template>

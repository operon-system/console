<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { HoverCardContent } from '../../../ui/hover-card';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <HoverCardContent
    align="end"
    :class="cn('flex w-64 flex-col gap-0 overflow-hidden p-0', props.class)"
  >
    <slot></slot>
  </HoverCardContent>
</template>

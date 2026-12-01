<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Badge } from '../../../ui/badge';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <Badge
    :class="cn('gap-1 px-2 py-0.5 font-normal text-xs', props.class)"
    variant="secondary"
    v-bind="$attrs"
  >
    <slot></slot>
  </Badge>
</template>

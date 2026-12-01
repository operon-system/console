<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Collapsible } from '../../../ui/collapsible';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <Collapsible :class="cn('not-prose mb-4 text-primary text-xs', props.class)">
    <slot></slot>
  </Collapsible>
</template>

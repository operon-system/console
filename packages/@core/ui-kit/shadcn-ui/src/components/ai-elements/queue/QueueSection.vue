<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Collapsible } from '../../../ui/collapsible';

interface QueueSectionProps {
  defaultOpen?: boolean;
  class?: HTMLAttributes['class'];
}

const props = withDefaults(defineProps<QueueSectionProps>(), {
  defaultOpen: true,
});
</script>

<template>
  <Collapsible :class="cn(props.class)" :default-open="props.defaultOpen">
    <slot></slot>
  </Collapsible>
</template>

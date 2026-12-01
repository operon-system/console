<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { CollapsibleContent } from '../../../ui/collapsible';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <CollapsibleContent :class="cn(props.class)">
    <slot></slot>
  </CollapsibleContent>
</template>

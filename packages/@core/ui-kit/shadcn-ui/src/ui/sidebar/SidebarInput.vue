<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { Input } from '@operon-core/shadcn-ui/ui/input';

import { cn } from 'cn';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <Input
    data-slot="sidebar-input"
    data-sidebar="input"
    :class="cn('bg-background h-8 w-full shadow-none', props.class)"
  >
    <slot></slot>
  </Input>
</template>

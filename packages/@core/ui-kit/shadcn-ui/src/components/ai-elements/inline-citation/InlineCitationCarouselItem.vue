<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { CarouselItem } from '../../../ui/carousel';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <CarouselItem :class="cn('flex w-full flex-col gap-2 p-4 pl-8', props.class)">
    <slot></slot>
  </CarouselItem>
</template>

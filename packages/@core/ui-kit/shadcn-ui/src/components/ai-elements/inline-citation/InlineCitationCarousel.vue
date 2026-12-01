<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Carousel } from '../../../ui/carousel';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <Carousel :class="cn('w-full', props.class)">
    <slot></slot>
  </Carousel>
</template>

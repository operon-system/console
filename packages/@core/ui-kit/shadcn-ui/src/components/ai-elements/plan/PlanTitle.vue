<script setup lang="ts">
import { CardTitle } from '../../../ui/card';
import { Shimmer } from '../../shimmer';
import { usePlan } from './context';

const { isStreaming } = usePlan();
</script>

<template>
  <CardTitle data-slot="plan-title" v-bind="$attrs">
    <Shimmer v-if="isStreaming">
      <slot></slot>
    </Shimmer>
    <slot v-else></slot>
  </CardTitle>
</template>

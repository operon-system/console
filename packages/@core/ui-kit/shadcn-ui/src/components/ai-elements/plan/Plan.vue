<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Card } from '../../../ui/card';
import { Collapsible } from '../../../ui/collapsible';
import { providePlan } from './context';

interface PlanProps {
  isStreaming?: boolean;
  class?: HTMLAttributes['class'];
}

const props = withDefaults(defineProps<PlanProps>(), {
  isStreaming: false,
});

providePlan({
  isStreaming: computed(() => props.isStreaming),
});
</script>

<template>
  <Collapsible as-child data-slot="plan" v-bind="props">
    <Card :class="cn('shadow-none', props.class)">
      <slot></slot>
    </Card>
  </Collapsible>
</template>

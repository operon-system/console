<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { ChevronsUpDownIcon } from '@lucide/vue';

import { Button } from '../../../ui/button';
import { CollapsibleTrigger } from '../../../ui/collapsible';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <CollapsibleTrigger as-child>
    <Button
      :class="cn('size-8', props.class)"
      data-slot="plan-trigger"
      size="icon"
      variant="ghost"
    >
      <ChevronsUpDownIcon class="size-4" />
      <span class="sr-only">Toggle plan</span>
    </Button>
  </CollapsibleTrigger>
</template>

<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { CommandInput } from '../../../ui/command';

interface Props {
  class?: HTMLAttributes['class'];
}

const props = defineProps<Props>();
</script>

<template>
  <CommandInput :class="cn('h-auto py-3.5', props.class)" v-bind="$attrs" />
</template>

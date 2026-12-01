<script lang="ts" setup>
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { BookmarkIcon } from '@lucide/vue';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <slot v-if="$slots.default"></slot>

  <BookmarkIcon
    v-else
    :class="cn('size-4 shrink-0', props.class)"
    v-bind="$attrs"
  />
</template>

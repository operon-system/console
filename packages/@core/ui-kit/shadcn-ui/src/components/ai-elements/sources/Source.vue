<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { BookIcon } from '@lucide/vue';

const props = defineProps<{
  href: string;
  title: string;
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <a
    :class="cn('flex items-center gap-2', props.class)"
    :href="props.href"
    rel="noreferrer"
    target="_blank"
  >
    <!-- Default slot content -->
    <slot>
      <BookIcon class="size-4 shrink-0" />
      <span class="block font-medium">{{ props.title }}</span>
    </slot>
  </a>
</template>

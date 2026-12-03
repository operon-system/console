<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import type { AttachmentMediaVariants } from './variants';

import { cn } from '@operon-core/shared/utils';

import { attachmentMediaVariants } from './variants';

const props = defineProps<{
  class?: HTMLAttributes['class'];
  variant?: AttachmentMediaVariants['variant'];
}>();
</script>

<template>
  <div
    data-slot="attachment-media"
    :data-variant="variant"
    :class="cn(attachmentMediaVariants({ variant }), props.class)"
  >
    <slot></slot>
  </div>
</template>

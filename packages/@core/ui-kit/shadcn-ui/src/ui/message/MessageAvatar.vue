<script lang="ts" setup>
import type { PrimitiveProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Primitive } from 'reka-ui';

interface Props extends PrimitiveProps {
  class?: HTMLAttributes['class'];
}
const props = withDefaults(defineProps<Props>(), {
  as: 'div',
});
</script>

<template>
  <Primitive
    data-slot="message-avatar"
    :as="as"
    :as-child="asChild"
    :class="
      cn(
        'flex size-8 shrink-0 items-center justify-center self-start overflow-hidden rounded-full border border-border bg-muted',
        props.class,
      )
    "
  >
    <slot></slot>
  </Primitive>
</template>

<script lang="ts" setup>
import type { DrawerOverlayProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { reactiveOmit } from '@vueuse/core';
import { DrawerOverlay } from 'reka-ui';

const props = defineProps<
  DrawerOverlayProps & { class?: HTMLAttributes['class']; zIndex?: number }
>();

const delegatedProps = reactiveOmit(props, 'class', 'zIndex');
</script>

<template>
  <DrawerOverlay
    data-slot="drawer-overlay"
    v-bind="delegatedProps"
    :style="zIndex === undefined ? undefined : { zIndex }"
    :class="
      cn(
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/80 duration-500',
        props.class,
      )
    "
  />
</template>

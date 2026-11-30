<script setup lang="ts">
import type { AlertDialogActionProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';

import { buttonVariants } from '@operon-core/shadcn-ui/ui/button';

import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { AlertDialogAction } from 'reka-ui';

const props = defineProps<
  AlertDialogActionProps & { class?: HTMLAttributes['class'] }
>();

const delegatedProps = reactiveOmit(props, 'class');
</script>

<template>
  <AlertDialogAction
    v-bind="delegatedProps"
    :class="cn(buttonVariants(), props.class)"
  >
    <slot></slot>
  </AlertDialogAction>
</template>

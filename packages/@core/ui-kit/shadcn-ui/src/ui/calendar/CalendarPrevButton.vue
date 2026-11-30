<script lang="ts" setup>
import type { CalendarPrevProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';

import { buttonVariants } from '@operon-core/shadcn-ui/ui/button';

import { ChevronLeft } from '@lucide/vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { CalendarPrev, useForwardProps } from 'reka-ui';

const props = defineProps<
  CalendarPrevProps & { class?: HTMLAttributes['class'] }
>();

const delegatedProps = reactiveOmit(props, 'class');

const forwardedProps = useForwardProps(delegatedProps);
</script>

<template>
  <CalendarPrev
    data-slot="calendar-prev-button"
    :class="
      cn(
        buttonVariants({ variant: 'outline' }),
        'pointer-events-auto size-7 bg-transparent p-0 opacity-50 hover:opacity-100',
        props.class,
      )
    "
    v-bind="forwardedProps"
  >
    <slot>
      <ChevronLeft class="size-4" />
    </slot>
  </CalendarPrev>
</template>

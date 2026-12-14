<script setup lang="ts">
import type { Component, HTMLAttributes } from 'vue';

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

export interface EmptyStateProps {
  /** Optional supporting copy rendered under the title. */
  description?: string;
  /** Description classes, for compact variants (`text-xs`). */
  descriptionClass?: HTMLAttributes['class'];
  /** Icon rendered inside the muted media tile. */
  icon?: Component;
  /** Overrides the icon tile styling (e.g. `size-5` for compact panels). */
  iconClass?: string;
  /** Root `Empty` classes, for sizing (`min-h-[200px]`, `py-12`, …). */
  class?: HTMLAttributes['class'];
  /** Title copy. Omit only for compact, description-only empty states. */
  title?: string;
  /** Title classes, for compact variants (`text-xs`). */
  titleClass?: HTMLAttributes['class'];
}

defineOptions({ name: 'EmptyState' });

const props = withDefaults(defineProps<EmptyStateProps>(), {
  class: undefined,
  description: undefined,
  descriptionClass: undefined,
  icon: undefined,
  iconClass: undefined,
  title: undefined,
  titleClass: undefined,
});
</script>

<template>
  <Empty :class="props.class">
    <EmptyHeader>
      <EmptyMedia v-if="icon" variant="icon">
        <component :is="icon" :class="cn('text-muted-foreground', iconClass)" />
      </EmptyMedia>
      <EmptyTitle v-if="title" :class="titleClass">{{ title }}</EmptyTitle>
      <EmptyDescription v-if="description" :class="descriptionClass">
        {{ description }}
      </EmptyDescription>
    </EmptyHeader>

    <EmptyContent v-if="$slots.default">
      <slot></slot>
    </EmptyContent>
  </Empty>
</template>

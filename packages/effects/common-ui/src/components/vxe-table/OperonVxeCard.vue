<script setup lang="ts">
import { $t } from '@operon/locales';

import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  Checkbox,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

defineOptions({ name: 'OperonVxeCard' });

const props = withDefaults(
  defineProps<{
    class?: string;
    interactive?: boolean;
    onToggleSelect?: () => void;
    selected?: boolean;
    selectLabel?: string;
  }>(),
  {
    class: undefined,
    interactive: false,
    onToggleSelect: undefined,
    selected: false,
    selectLabel: undefined,
  },
);
</script>

<template>
  <Card
    :class="
      cn(
        'h-full min-w-0 gap-4 py-4 transition-colors',
        selected && 'border-primary/60 ring-primary/25 ring-1',
        interactive && 'hover:border-primary/40 cursor-pointer',
        props.class,
      )
    "
    :data-selected="selected ? 'true' : undefined"
    data-testid="vxe-card-item"
  >
    <CardHeader class="min-w-0 px-4">
      <slot name="header"></slot>
      <CardAction
        v-if="onToggleSelect || $slots.action"
        class="flex items-center gap-1.5"
      >
        <slot name="action"></slot>
        <Checkbox
          v-if="onToggleSelect"
          :aria-label="selectLabel ?? $t('common.table.selectItem')"
          class="mt-0.5 shrink-0 cursor-pointer"
          data-testid="vxe-card-checkbox"
          :model-value="selected"
          @click.stop
          @update:model-value="() => onToggleSelect?.()"
        />
      </CardAction>
    </CardHeader>

    <CardContent v-if="$slots.content" class="flex min-w-0 flex-col gap-3 px-4">
      <slot name="content"></slot>
    </CardContent>

    <CardFooter
      v-if="$slots.footer"
      class="mt-auto flex min-w-0 items-center gap-2 border-t px-4 pt-3.5"
    >
      <slot name="footer"></slot>
    </CardFooter>
  </Card>
</template>

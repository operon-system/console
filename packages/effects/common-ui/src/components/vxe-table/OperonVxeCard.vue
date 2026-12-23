<script setup lang="ts">
import { $t } from '@operon/locales';

import {
  Card,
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
        'flex h-full min-w-0 flex-col gap-3 overflow-hidden py-3.5 transition-shadow',
        selected && 'border-primary/60 ring-primary/40 ring-2',
        interactive && 'hover:border-primary/40 cursor-pointer',
        props.class,
      )
    "
    :data-selected="selected ? 'true' : undefined"
    data-testid="vxe-card-item"
  >
    <CardHeader class="min-w-0 gap-1.5 px-4">
      <div v-if="onToggleSelect" class="flex min-w-0 items-start gap-2">
        <div class="min-w-0 flex-1">
          <slot name="header"></slot>
        </div>
        <Checkbox
          :aria-label="selectLabel ?? $t('common.table.selectItem')"
          class="mt-0.5 shrink-0 cursor-pointer"
          data-testid="vxe-card-checkbox"
          :model-value="selected"
          @click.stop
          @update:model-value="() => onToggleSelect?.()"
        />
      </div>
      <slot v-else name="header"></slot>
    </CardHeader>

    <CardContent
      v-if="$slots.content"
      class="flex min-w-0 flex-col gap-2.5 px-4"
    >
      <slot name="content"></slot>
    </CardContent>

    <CardFooter
      v-if="$slots.footer"
      class="mt-auto flex min-w-0 items-center gap-2 px-4"
    >
      <slot name="footer"></slot>
    </CardFooter>
  </Card>
</template>

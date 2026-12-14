<script setup lang="ts">
import type { ButtonVariants } from '@operon-core/shadcn-ui';

import type { TableRowActionGroup } from './types';

import { computed, ref } from 'vue';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { MoreHorizontal } from '@lucide/vue';

import ActionMenuItems from './ActionMenuItems.vue';
import { filterVisibleActionGroups } from './registry';

const props = withDefaults(
  defineProps<{
    align?: 'center' | 'end' | 'start';
    contentClass?: string;
    groups?: TableRowActionGroup[];
    justify?: 'end' | 'start';
    resolveGroups?: () => TableRowActionGroup[];
    side?: 'bottom' | 'left' | 'right' | 'top';
    testIdPrefix?: string;
    triggerClass?: string;
    triggerLabel?: string;
    triggerSize?: ButtonVariants['size'];
    triggerTestId?: string;
    triggerVariant?: ButtonVariants['variant'];
  }>(),
  {
    align: 'end',
    contentClass: 'min-w-44 w-max max-w-64',
    groups: undefined,
    justify: 'start',
    resolveGroups: undefined,
    side: undefined,
    testIdPrefix: 'row-action',
    triggerClass: undefined,
    triggerLabel: 'Actions',
    triggerSize: 'icon-xs',
    triggerTestId: 'table-row-actions-trigger',
    triggerVariant: 'ghost',
  },
);

const menuOpen = ref(false);

const staticVisibleGroups = computed(() =>
  props.groups ? filterVisibleActionGroups(props.groups) : [],
);

const hasTrigger = computed(
  () => Boolean(props.resolveGroups) || staticVisibleGroups.value.length > 0,
);

const visibleGroups = computed(() => {
  if (props.resolveGroups) {
    return menuOpen.value
      ? filterVisibleActionGroups(props.resolveGroups())
      : [];
  }
  return staticVisibleGroups.value;
});
</script>

<template>
  <div
    :class="
      cn(
        'flex items-center gap-1',
        justify === 'end' ? 'justify-end' : 'justify-start',
      )
    "
    @click.stop
  >
    <slot name="leading"></slot>

    <DropdownMenu v-if="hasTrigger" v-model:open="menuOpen">
      <DropdownMenuTrigger as-child>
        <Button
          type="button"
          :size="triggerSize"
          :variant="triggerVariant"
          :class="triggerClass"
          :data-testid="triggerTestId"
          :aria-label="triggerLabel"
          :title="triggerLabel"
        >
          <slot name="trigger-content">
            <MoreHorizontal />
          </slot>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        v-if="visibleGroups.length > 0 || !resolveGroups"
        :align="align"
        :side="side"
        :class="contentClass"
      >
        <ActionMenuItems
          :groups="visibleGroups"
          :test-id-prefix="testIdPrefix"
        />
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>

<script setup lang="ts">
import type { TableRowActionGroup } from './types';

import { computed } from 'vue';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { MoreHorizontal } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    align?: 'center' | 'end' | 'start';
    contentClass?: string;
    groups: TableRowActionGroup[];
    justify?: 'end' | 'start';
    triggerLabel?: string;
  }>(),
  {
    align: 'end',
    contentClass: 'min-w-44 w-max max-w-64',
    justify: 'start',
    triggerLabel: 'Actions',
  },
);

const visibleGroups = computed(() =>
  props.groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.hidden),
    }))
    .filter((group) => group.items.length > 0),
);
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

    <DropdownMenu v-if="visibleGroups.length > 0">
      <DropdownMenuTrigger as-child>
        <Button
          size="icon-xs"
          variant="ghost"
          data-testid="table-row-actions-trigger"
          :aria-label="triggerLabel"
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent :align="align" :class="contentClass">
        <template v-for="(group, index) in visibleGroups" :key="group.id">
          <DropdownMenuSeparator v-if="index > 0" />
          <DropdownMenuGroup>
            <DropdownMenuItem
              v-for="item in group.items"
              :key="item.id"
              :data-testid="`row-action-${item.id}`"
              :disabled="item.disabled"
              :variant="item.destructive ? 'destructive' : 'default'"
              @select="item.onSelect()"
            >
              <component :is="item.icon" v-if="item.icon" />
              <span>{{ item.label }}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </template>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>

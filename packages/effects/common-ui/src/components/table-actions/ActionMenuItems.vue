<script setup lang="ts">
import type { TableRowActionGroup, TableRowActionItem } from './types';

import { computed } from 'vue';

import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { useActionMenuIcons } from './registry';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    groups: TableRowActionGroup[];
    itemClass?: string;
    showIcons?: boolean;
    subContentClass?: string;
    testIdPrefix?: string;
  }>(),
  {
    disabled: false,
    itemClass: undefined,
    showIcons: undefined,
    subContentClass: 'w-48',
    testIdPrefix: 'row-action',
  },
);

const emit = defineEmits<{
  select: [item: TableRowActionItem];
}>();

const { showMenuIcons } = useActionMenuIcons();

const effectiveShowIcons = computed(() =>
  props.showIcons === undefined ? showMenuIcons.value : props.showIcons,
);

const showRootIconSlot = computed(
  () =>
    effectiveShowIcons.value &&
    props.groups.some((g) => g.items.some((i) => !i.hidden && Boolean(i.icon))),
);

function visibleChildren(item: TableRowActionItem): TableRowActionItem[] {
  return (item.children ?? []).filter((child) => !child.hidden);
}

function showSubIconSlot(item: TableRowActionItem): boolean {
  return (
    effectiveShowIcons.value &&
    visibleChildren(item).some((child) => Boolean(child.icon))
  );
}

function handleSelect(item: TableRowActionItem) {
  emit('select', item);
  item.onSelect?.();
}
</script>

<template>
  <template v-for="(group, index) in groups" :key="group.id">
    <DropdownMenuSeparator v-if="index > 0" />
    <DropdownMenuGroup>
      <template v-for="item in group.items" :key="item.id">
        <DropdownMenuSub v-if="visibleChildren(item).length > 0">
          <DropdownMenuSubTrigger
            :class="props.itemClass"
            :data-testid="`${props.testIdPrefix}-${item.id}`"
            :disabled="props.disabled || item.disabled"
          >
            <span
              v-if="showRootIconSlot"
              aria-hidden="true"
              class="inline-flex size-4 shrink-0 items-center justify-center"
            >
              <component
                :is="item.icon"
                v-if="item.icon"
                :class="cn('size-4', item.iconClass)"
              />
            </span>
            <span>{{ item.label }}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent :class="props.subContentClass">
            <DropdownMenuGroup>
              <DropdownMenuItem
                v-for="child in visibleChildren(item)"
                :key="child.id"
                :class="props.itemClass"
                :data-testid="`${props.testIdPrefix}-${child.id}`"
                :disabled="props.disabled || child.disabled"
                :variant="child.destructive ? 'destructive' : 'default'"
                @select="handleSelect(child)"
              >
                <span
                  v-if="showSubIconSlot(item)"
                  aria-hidden="true"
                  class="inline-flex size-4 shrink-0 items-center justify-center"
                >
                  <component
                    :is="child.icon"
                    v-if="child.icon"
                    :class="cn('size-4', child.iconClass)"
                  />
                </span>
                <span>{{ child.label }}</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuItem
          v-else
          :class="props.itemClass"
          :data-testid="`${props.testIdPrefix}-${item.id}`"
          :disabled="props.disabled || item.disabled"
          :variant="item.destructive ? 'destructive' : 'default'"
          @select="handleSelect(item)"
        >
          <span
            v-if="showRootIconSlot"
            aria-hidden="true"
            class="inline-flex size-4 shrink-0 items-center justify-center"
          >
            <component
              :is="item.icon"
              v-if="item.icon"
              :class="cn('size-4', item.iconClass)"
            />
          </span>
          <span>{{ item.label }}</span>
        </DropdownMenuItem>
      </template>
    </DropdownMenuGroup>
  </template>
</template>

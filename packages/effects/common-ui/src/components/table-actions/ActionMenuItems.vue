<script setup lang="ts">
import type { TableRowActionGroup, TableRowActionItem } from './types';

import { computed, ref, watch } from 'vue';

import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { ChevronLeft, ChevronRight } from '@lucide/vue';

import { filterVisibleActionGroups, useActionMenuIcons } from './registry';

defineOptions({ name: 'ActionMenuItems' });

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    drilldown?: boolean;
    groups: TableRowActionGroup[];
    itemClass?: string;
    showIcons?: boolean;
    subContentClass?: string;
    testIdPrefix?: string;
  }>(),
  {
    disabled: false,
    drilldown: true,
    itemClass: undefined,
    showIcons: undefined,
    subContentClass: 'w-max max-w-64 min-w-44',
    testIdPrefix: 'row-action',
  },
);

const emit = defineEmits<{
  select: [item: TableRowActionItem];
}>();

const { showMenuIcons } = useActionMenuIcons();
const viewStack = ref<TableRowActionItem[]>([]);

watch(
  () => props.groups,
  () => {
    viewStack.value = [];
  },
);

const currentSubmenu = computed(() =>
  props.drilldown ? (viewStack.value.at(-1) ?? null) : null,
);

const activeGroups = computed(() =>
  currentSubmenu.value ? resolveChildGroups(currentSubmenu.value) : props.groups,
);

const effectiveShowIcons = computed(() =>
  props.showIcons === undefined ? showMenuIcons.value : props.showIcons,
);

const showRootIconSlot = computed(
  () =>
    effectiveShowIcons.value &&
    activeGroups.value.some((g) =>
      g.items.some((i) => !i.hidden && Boolean(i.icon)),
    ),
);

function resolveChildGroups(item: TableRowActionItem): TableRowActionGroup[] {
  if (Array.isArray(item.childGroups) && item.childGroups.length > 0) {
    return filterVisibleActionGroups(item.childGroups);
  }
  const children = (item.children ?? []).filter((child) => !child.hidden);
  return children.length > 0
    ? [{ id: `${item.id}-children`, items: children }]
    : [];
}

function enterSubmenu(item: TableRowActionItem) {
  viewStack.value = [...viewStack.value, item];
}

function goBack() {
  if (viewStack.value.length > 0) {
    viewStack.value = viewStack.value.slice(0, -1);
  }
}

function handleSelect(item: TableRowActionItem) {
  emit('select', item);
  item.onSelect?.();
}
</script>

<template>
  <div
    v-if="currentSubmenu"
    class="border-border mb-1 border-b px-1 py-0.5"
  >
    <button
      :aria-label="currentSubmenu.label"
      class="hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-1.5 rounded-sm px-1.5 py-1 text-xs font-medium transition-colors"
      :data-testid="`${props.testIdPrefix}-back`"
      type="button"
      @click.stop="goBack"
    >
      <ChevronLeft class="size-3.5 shrink-0 opacity-70" />
      <span class="truncate">{{ currentSubmenu.label }}</span>
    </button>
  </div>

  <template v-for="(group, index) in activeGroups" :key="group.id">
    <DropdownMenuSeparator v-if="index > 0" />
    <DropdownMenuGroup>
      <template v-for="item in group.items" :key="item.id">
        <DropdownMenuItem
          v-if="props.drilldown && resolveChildGroups(item).length > 0"
          :class="props.itemClass"
          :data-testid="`${props.testIdPrefix}-${item.id}`"
          :disabled="props.disabled || item.disabled"
          @select.prevent="enterSubmenu(item)"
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
          <span class="truncate">{{ item.label }}</span>
          <ChevronRight class="ml-auto size-4 shrink-0 opacity-50" />
        </DropdownMenuItem>

        <DropdownMenuSub v-else-if="resolveChildGroups(item).length > 0">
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
            <ActionMenuItems
              :disabled="props.disabled"
              :drilldown="false"
              :groups="resolveChildGroups(item)"
              :item-class="props.itemClass"
              :show-icons="effectiveShowIcons"
              :sub-content-class="props.subContentClass"
              :test-id-prefix="props.testIdPrefix"
              @select="emit('select', $event)"
            />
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

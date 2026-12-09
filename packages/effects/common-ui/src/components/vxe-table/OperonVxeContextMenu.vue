<script
  setup
  lang="ts"
  generic="TData extends Record<string, any> = Record<string, any>"
>
import type { VxeTableDefines } from 'vxe-table';

import type { TableRowActionGroup } from '../table-actions';

import { nextTick, onBeforeUnmount, ref, watch } from 'vue';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import { ActionMenuItems, filterVisibleActionGroups } from '../table-actions';

defineOptions({ name: 'OperonVxeContextMenu' });

const props = defineProps<{
  resolveActions: (row: TData) => TableRowActionGroup[];
  resolveHeaderLabel?: (row: TData) => string | undefined;
}>();

const canTeleportAnchor = typeof document !== 'undefined';

const state = ref<{
  groups: TableRowActionGroup[];
  headerLabel?: string;
  menuKey: number;
  open: boolean;
  x: number;
  y: number;
}>({
  groups: [],
  headerLabel: undefined,
  menuKey: 0,
  open: false,
  x: 0,
  y: 0,
});

let disposed = false;
let openSeq = 0;

function close() {
  openSeq += 1;
  if (state.value.open) {
    state.value.open = false;
  }
}

function isInsideMenu(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest('[data-testid="vxe-context-menu-content"]'))
  );
}

function handleViewportScrollOrWheel(event: Event) {
  if (isInsideMenu(event.target)) {
    return;
  }
  close();
}

function attachViewportDismissListeners() {
  if (typeof window === 'undefined') return;
  window.addEventListener('scroll', handleViewportScrollOrWheel, {
    capture: true,
    passive: true,
  });
  window.addEventListener('wheel', handleViewportScrollOrWheel, {
    capture: true,
    passive: true,
  });
  window.addEventListener('resize', close, { passive: true });
  window.addEventListener('blur', close);
}

function detachViewportDismissListeners() {
  if (typeof window === 'undefined') return;
  window.removeEventListener('scroll', handleViewportScrollOrWheel, {
    capture: true,
  });
  window.removeEventListener('wheel', handleViewportScrollOrWheel, {
    capture: true,
  });
  window.removeEventListener('resize', close);
  window.removeEventListener('blur', close);
}

watch(
  () => state.value.open,
  (isOpen) => {
    if (isOpen) {
      attachViewportDismissListeners();
    } else {
      detachViewportDismissListeners();
    }
  },
);

onBeforeUnmount(() => {
  disposed = true;
  detachViewportDismissListeners();
  close();
});

function resolveMenuPoint(
  params: VxeTableDefines.CellMenuEventParams<TData>,
): undefined | { x: number; y: number } {
  const evt = params.$event as MouseEvent | undefined;
  if (
    evt &&
    typeof evt.clientX === 'number' &&
    typeof evt.clientY === 'number' &&
    (evt.clientX !== 0 || evt.clientY !== 0)
  ) {
    return { x: evt.clientX, y: evt.clientY };
  }
  const rect = (
    params.cell as HTMLElement | undefined
  )?.getBoundingClientRect();
  if (!rect) return undefined;
  return {
    x: Math.round(rect.left + rect.width / 2),
    y: Math.round(rect.top + rect.height / 2),
  };
}

async function openAtCell(params: VxeTableDefines.CellMenuEventParams<TData>) {
  if (params.type !== 'body' || !params.row) return;

  const targetEl = params.$event?.target as HTMLElement | null;
  if (
    targetEl &&
    (['INPUT', 'TEXTAREA'].includes(targetEl.tagName) ||
      targetEl.isContentEditable)
  ) {
    return;
  }

  const visibleGroups = filterVisibleActionGroups(
    props.resolveActions(params.row),
  );
  if (visibleGroups.length === 0) return;

  const point = resolveMenuPoint(params);
  if (!point) return;

  params.$event?.preventDefault?.();
  const currentSeq = ++openSeq;
  state.value = {
    groups: visibleGroups,
    headerLabel: props.resolveHeaderLabel?.(params.row),
    menuKey: state.value.menuKey + 1,
    open: false,
    x: point.x,
    y: point.y,
  };
  await nextTick();
  if (!disposed && openSeq === currentSeq) {
    state.value.open = true;
  }
}

defineExpose({
  close,
  openAtCell,
});
</script>

<template>
  <DropdownMenu :key="state.menuKey" v-model:open="state.open" :modal="false">
    <Teleport to="body" :disabled="!canTeleportAnchor">
      <DropdownMenuTrigger as-child>
        <span
          aria-hidden="true"
          data-testid="vxe-context-menu-anchor"
          :data-menu-key="state.menuKey"
          class="pointer-events-none fixed z-50 h-0 w-0 opacity-0"
          :style="{
            left: `${state.x}px`,
            top: `${state.y}px`,
          }"
        ></span>
      </DropdownMenuTrigger>
    </Teleport>
    <DropdownMenuContent
      align="start"
      side="bottom"
      :side-offset="0"
      :align-offset="0"
      :collision-padding="8"
      class="w-max max-w-64 min-w-44"
      data-testid="vxe-context-menu-content"
    >
      <template v-if="state.headerLabel">
        <DropdownMenuLabel
          class="text-xs font-medium"
          data-testid="vxe-context-menu-header"
        >
          {{ state.headerLabel }}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
      </template>
      <ActionMenuItems
        :groups="state.groups"
        test-id-prefix="vxe-context-action"
      />
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<script setup lang="ts">
import { computed, onUnmounted } from 'vue';

import {
  OperonScrollbar,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@operon-core/shadcn-ui';

import { useWorkbenchService } from '../context/workbench-context';
import { useGhostSash } from '../hooks/use-ghost-sash';

interface Props {
  collapseThreshold?: number;
  draggable?: boolean;
  maxWidth?: number;
  minWidth?: number;
  zIndex?: number;
}

defineOptions({
  name: 'AuxiliaryBarPart',
});

const props = withDefaults(defineProps<Props>(), {
  collapseThreshold: 140,
  draggable: true,
  maxWidth: 440,
  minWidth: 200,
  zIndex: undefined,
});

const workbench = useWorkbenchService();
const sash = useGhostSash();

const isMobile = computed(() => workbench.contextKeys.value.isMobile);
const isVisible = computed(() => workbench.contextKeys.value.auxiliaryVisible);
const showDragHandle = computed(() => props.draggable && !isMobile.value);

function handleUpdateOpenMobile(open: boolean) {
  workbench.mobileAuxiliaryOpen.value = open;
}

function handleStartDrag(event: MouseEvent) {
  sash.startDrag(event, {
    collapseThreshold: props.collapseThreshold,
    initialWidth: workbench.auxiliaryWidth.value,
    maxWidth: props.maxWidth,
    minWidth: props.minWidth,
    onCommit: (nextWidth) => workbench.setAuxiliaryWidth(nextWidth),
    onSnapClose: () => {
      workbench.auxiliaryOpen.value = false;
    },
    side: 'right',
  });
}

onUnmounted(() => {
  sash.endDrag();
});
</script>

<template>
  <Sheet
    v-if="isMobile"
    :open="isVisible"
    @update:open="handleUpdateOpenMobile"
  >
    <SheetContent
      side="right"
      :show-close-button="false"
      :z-index="zIndex"
      data-layout-region="workbench-auxiliary"
      data-mobile="true"
      class="w-72 bg-sidebar p-0 text-sidebar-foreground [&>button]:hidden"
    >
      <SheetHeader class="sr-only">
        <SheetTitle>Secondary Sidebar</SheetTitle>
        <SheetDescription>Displays secondary activity tools.</SheetDescription>
      </SheetHeader>
      <aside class="flex h-full w-full flex-col">
        <div
          v-if="$slots.header"
          data-layout-region="workbench-auxiliary-header"
          class="flex h-9 shrink-0 items-center justify-between border-b border-sidebar-border/60 px-3"
        >
          <slot name="header"></slot>
        </div>
        <div class="min-h-0 flex-1 overflow-hidden">
          <OperonScrollbar class="h-full flex-1" shadow shadow-border>
            <slot></slot>
          </OperonScrollbar>
        </div>
      </aside>
    </SheetContent>
  </Sheet>

  <aside
    v-else-if="isVisible"
    data-layout-region="workbench-auxiliary"
    :style="{ width: `${workbench.auxiliaryWidth.value}px` }"
    class="relative flex h-full shrink-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground [contain:layout_style]"
  >
    <div
      v-if="$slots.header"
      data-layout-region="workbench-auxiliary-header"
      class="flex h-9 shrink-0 items-center justify-between border-b border-sidebar-border/60 px-3"
    >
      <slot name="header"></slot>
    </div>

    <div
      data-layout-region="workbench-auxiliary-content"
      class="min-h-0 flex-1 overflow-hidden"
    >
      <OperonScrollbar class="h-full flex-1" shadow shadow-border>
        <slot></slot>
      </OperonScrollbar>
    </div>

    <div
      v-if="showDragHandle"
      data-layout-region="workbench-auxiliary-resize-handle"
      role="separator"
      aria-orientation="vertical"
      class="absolute inset-y-0 left-0 z-30 w-1.5 cursor-col-resize transition-colors hover:bg-primary/50"
      :class="sash.isDragging.value && 'bg-primary'"
      @mousedown="handleStartDrag"
    ></div>

    <div
      v-if="sash.isDragging.value"
      data-layout-region="workbench-auxiliary-ghost-sash"
      :style="{
        transform: `translate3d(${sash.ghostOffsetX.value}px, 0, 0)`,
      }"
      class="pointer-events-none absolute inset-y-0 left-0 z-40 w-0.5 will-change-transform"
      :class="sash.isSnapClose.value ? 'bg-destructive' : 'bg-primary'"
    ></div>
  </aside>
</template>

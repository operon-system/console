<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';

import {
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
  maxHeight?: number;
  minHeight?: number;
  zIndex?: number;
}

defineOptions({
  name: 'PanelPart',
});

const props = withDefaults(defineProps<Props>(), {
  collapseThreshold: 88,
  draggable: true,
  maxHeight: 640,
  minHeight: 140,
  zIndex: undefined,
});

const workbench = useWorkbenchService();
const sash = useGhostSash();

const isMobile = computed(() => workbench.contextKeys.value.isMobile);
const isVisible = computed(() => workbench.contextKeys.value.panelVisible);
const isMaximized = computed(() => workbench.contextKeys.value.panelMaximized);
const hasBeenOpened = ref(isVisible.value);
const showDragHandle = computed(
  () => props.draggable && !isMobile.value && !isMaximized.value,
);

watch(
  isVisible,
  (visible) => {
    if (visible) {
      hasBeenOpened.value = true;
    }
  },
  { immediate: true },
);

function handleUpdateOpenMobile(open: boolean) {
  workbench.mobilePanelOpen.value = open;
}

function handleStartDrag(event: MouseEvent) {
  sash.startDrag(event, {
    axis: 'vertical',
    collapseThreshold: props.collapseThreshold,
    initialSize: workbench.panelHeight.value,
    maxSize: props.maxHeight,
    minSize: props.minHeight,
    onCommit: (nextHeight) => workbench.setPanelHeight(nextHeight),
    onSnapClose: () => {
      workbench.panelOpen.value = false;
    },
    side: 'bottom',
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
      side="bottom"
      :show-close-button="false"
      :z-index="zIndex"
      data-layout-region="workbench-panel"
      data-mobile="true"
      class="flex h-[72dvh] flex-col bg-sidebar p-0 text-sidebar-foreground [&>button]:hidden"
    >
      <SheetHeader class="sr-only">
        <SheetTitle>Workbench Panel</SheetTitle>
        <SheetDescription>
          Terminal, logs, tasks, and services.
        </SheetDescription>
      </SheetHeader>
      <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <slot></slot>
      </div>
    </SheetContent>
  </Sheet>

  <section
    v-else-if="hasBeenOpened"
    v-show="isVisible"
    data-layout-region="workbench-panel"
    :style="
      isMaximized ? undefined : { height: `${workbench.panelHeight.value}px` }
    "
    :class="isMaximized ? 'min-h-0 flex-1' : 'shrink-0'"
    class="relative flex min-w-0 flex-col border-t border-sidebar-border/60 bg-sidebar text-sidebar-foreground [contain:layout_style]"
  >
    <div
      v-if="showDragHandle"
      data-layout-region="workbench-panel-resize-handle"
      role="separator"
      aria-orientation="horizontal"
      class="absolute inset-x-0 top-0 z-30 h-1.5 cursor-row-resize transition-colors hover:bg-primary/50"
      :class="sash.isDragging.value && 'bg-primary'"
      @mousedown="handleStartDrag"
    ></div>

    <div
      v-if="sash.isDragging.value"
      data-layout-region="workbench-panel-ghost-sash"
      :style="{
        transform: `translate3d(0, ${sash.ghostOffsetY.value}px, 0)`,
      }"
      class="pointer-events-none absolute inset-x-0 top-0 z-40 h-0.5 will-change-transform"
      :class="sash.isSnapClose.value ? 'bg-destructive' : 'bg-primary'"
    ></div>

    <div
      data-layout-region="workbench-panel-content"
      class="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <slot></slot>
    </div>
  </section>
</template>

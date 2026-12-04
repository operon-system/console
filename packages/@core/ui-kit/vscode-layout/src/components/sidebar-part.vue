<script setup lang="ts">
import { computed, onUnmounted } from 'vue';

import {
  OperonScrollbar,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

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
  name: 'SidebarPart',
});

const props = withDefaults(defineProps<Props>(), {
  collapseThreshold: 120,
  draggable: true,
  maxWidth: 360,
  minWidth: 180,
  zIndex: undefined,
});

const workbench = useWorkbenchService();
const sash = useGhostSash();

const isMobile = computed(() => workbench.contextKeys.value.isMobile);
const isCollapsed = computed(
  () => workbench.contextKeys.value.sidebarCollapsed,
);
const isVisible = computed(() => {
  if (!workbench.contextKeys.value.hasSidebar) {
    return false;
  }
  if (isMobile.value) {
    return true;
  }
  return workbench.contextKeys.value.sidebarVisible;
});

const showDragHandle = computed(
  () => props.draggable && !isMobile.value && !isCollapsed.value,
);

function handleUpdateOpenMobile(open: boolean) {
  workbench.mobileDrawerOpen.value = open;
}

function handleStartDrag(event: MouseEvent) {
  sash.startDrag(event, {
    collapseThreshold: props.collapseThreshold,
    initialWidth: workbench.sidebarWidth.value,
    maxWidth: props.maxWidth,
    minWidth: props.minWidth,
    onCommit: (nextWidth) => workbench.setSidebarWidth(nextWidth),
    onSnapClose: () => workbench.setSidebarMode('hidden'),
  });
}

onUnmounted(() => {
  sash.endDrag();
});
</script>

<template>
  <Sidebar
    v-if="isVisible"
    :collapsible="isMobile ? 'offcanvas' : 'icon'"
    :disable-transition="sash.isDragging.value"
    :discrete-resize="true"
    :is-mobile="isMobile"
    :open="!isCollapsed"
    :open-mobile="workbench.mobileDrawerOpen.value"
    :z-index="zIndex"
    variant="sidebar"
    @update:open-mobile="handleUpdateOpenMobile"
  >
    <SidebarHeader
      v-if="$slots.header"
      data-layout-region="workbench-sidebar-header"
      :class="cn('shrink-0 p-2', isCollapsed && 'items-center px-1.5')"
    >
      <slot :collapsed="isCollapsed" name="header"></slot>
    </SidebarHeader>

    <SidebarContent
      data-layout-region="workbench-sidebar-content"
      class="min-h-0 flex-1 overflow-hidden p-0"
    >
      <OperonScrollbar class="h-full flex-1" shadow shadow-border>
        <slot :collapsed="isCollapsed"></slot>
      </OperonScrollbar>
    </SidebarContent>

    <SidebarFooter
      v-if="$slots.footer"
      data-layout-region="workbench-sidebar-footer"
      :class="
        cn(
          'shrink-0 border-t border-sidebar-border/60 p-2',
          isCollapsed && 'items-center px-1.5',
        )
      "
    >
      <slot :collapsed="isCollapsed" name="footer"></slot>
    </SidebarFooter>

    <div
      v-if="showDragHandle"
      data-layout-region="workbench-sidebar-resize-handle"
      role="separator"
      aria-orientation="vertical"
      class="absolute inset-y-0 right-0 z-30 w-1.5 cursor-col-resize transition-colors hover:bg-primary/50"
      :class="sash.isDragging.value && 'bg-primary'"
      @mousedown="handleStartDrag"
    ></div>

    <div
      v-if="sash.isDragging.value"
      data-layout-region="workbench-ghost-sash"
      :style="{
        transform: `translate3d(${sash.ghostOffsetX.value}px, 0, 0)`,
      }"
      class="pointer-events-none absolute inset-y-0 right-0 z-40 w-0.5 will-change-transform"
      :class="sash.isSnapClose.value ? 'bg-destructive' : 'bg-primary'"
    ></div>
  </Sidebar>
</template>

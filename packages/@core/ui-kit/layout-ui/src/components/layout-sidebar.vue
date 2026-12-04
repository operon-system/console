<script setup lang="ts">
import type { SidebarVariant } from '@operon-core/shadcn-ui';
import type { ThemeModeType } from '@operon-core/typings';

import { computed, onUnmounted, useSlots } from 'vue';

import {
  OperonScrollbar,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { useSidebarDrag } from '../hooks/use-sidebar-drag';
import { SidebarCollapseButton, SidebarFixedButton } from './widgets';

interface Props {
  /**
   * Collapsed rail width in pixels.
   */
  collapseWidth?: number;
  /**
   * Allow drag resizing the desktop sidebar width.
   */
  draggable?: boolean;
  /**
   * Whether mobile viewport drawer mode is active.
   */
  isMobile?: boolean;
  /**
   * Maximum drag-resize width in pixels.
   */
  maxWidth?: number;
  /**
   * Whether to show bottom collapse toggle button.
   */
  showCollapseButton?: boolean;
  /**
   * Whether to show bottom pin toggle button.
   */
  showFixedButton?: boolean;
  /**
   * Theme class applied to sidebar surface.
   */
  theme: ThemeModeType;
  /**
   * Shadcn sidebar visual variant.
   */
  variant?: SidebarVariant;
  /**
   * Active desktop sidebar width in pixels (expanded or collapsed).
   */
  width: number;
  /**
   * Overlay z-index for mobile Sheet drawer.
   */
  zIndex?: number;
}

const props = withDefaults(defineProps<Props>(), {
  collapseWidth: 60,
  draggable: false,
  isMobile: false,
  maxWidth: 320,
  showCollapseButton: true,
  showFixedButton: true,
  variant: 'sidebar',
  zIndex: 0,
});

const emit = defineEmits<{
  leave: [];
  'update:width': [width: number];
}>();

const collapse = defineModel<boolean>('collapse');
const expandOnHovering = defineModel<boolean>('expandOnHovering');
const expandOnHover = defineModel<boolean>('expandOnHover');

const slots = useSlots();
const dragApi = useSidebarDrag();

const showFooter = computed(() => {
  return (
    Boolean(slots.footer) ||
    props.showCollapseButton ||
    (!collapse.value && props.showFixedButton)
  );
});

const overlayExpanded = computed(() => {
  return (
    !props.isMobile && !expandOnHover.value && Boolean(expandOnHovering.value)
  );
});

const resolvedOpen = computed(() => !collapse.value);

const mobileOpen = computed(() => (props.isMobile ? !collapse.value : false));

const showDragBar = computed(() => {
  return Boolean(props.draggable && !collapse.value && !props.isMobile);
});

function handleUpdateOpenMobile(open: boolean) {
  if (props.isMobile) {
    collapse.value = !open;
  }
}

function handleMouseenter(e: MouseEvent) {
  // Mobile drawer mode does not have hover semantics: synthetic mouse events must not mutate collapse state
  if (props.isMobile) {
    return;
  }
  if (e?.offsetX < 10) {
    return;
  }

  if (expandOnHover.value) {
    return;
  }
  if (!expandOnHovering.value) {
    collapse.value = false;
  }
  expandOnHovering.value = true;
}

function handleMouseleave() {
  if (expandOnHover.value || props.isMobile) {
    return;
  }

  expandOnHovering.value = false;
  collapse.value = true;
  emit('leave');
}

function handleDragSidebar(event: MouseEvent) {
  dragApi.startDrag(event, {
    initialWidth: props.width,
    maxWidth: props.maxWidth,
    minWidth: props.collapseWidth,
    onCommit: (nextWidth) => emit('update:width', nextWidth),
  });
}

onUnmounted(() => {
  dragApi.endDrag();
});
</script>

<template>
  <Sidebar
    :collapsible="isMobile ? 'offcanvas' : 'icon'"
    :disable-transition="Boolean(dragApi.isDragging)"
    :discrete-resize="true"
    :is-mobile="isMobile"
    :open="resolvedOpen"
    :open-mobile="mobileOpen"
    :overlay-expanded="overlayExpanded"
    :theme="theme"
    :variant="variant"
    :z-index="zIndex"
    :container-class="variant === 'inset' ? 'border-r-0 p-2' : 'border-r-0'"
    @mouseenter="handleMouseenter"
    @mouseleave="handleMouseleave"
    @update:open-mobile="handleUpdateOpenMobile"
  >
    <SidebarHeader
      v-if="$slots.header"
      data-layout-region="sidebar-header"
      :class="cn('shrink-0 p-2', collapse && 'items-center px-1.5')"
    >
      <slot :collapsed="Boolean(collapse)" name="header"></slot>
    </SidebarHeader>

    <SidebarContent
      data-layout-region="sidebar-content"
      class="min-h-0 flex-1 overflow-hidden p-0"
    >
      <OperonScrollbar class="h-full flex-1" shadow shadow-border>
        <slot></slot>
      </OperonScrollbar>
    </SidebarContent>

    <SidebarFooter
      v-if="showFooter"
      data-layout-region="sidebar-footer"
      :class="
        cn(
          'shrink-0 flex-row items-center border-t border-sidebar-border/60 p-2',
          collapse ? 'justify-center px-1.5' : 'justify-between px-3',
        )
      "
    >
      <slot :collapsed="Boolean(collapse)" name="footer">
        <SidebarCollapseButton
          v-if="showCollapseButton"
          v-model:collapsed="collapse"
        />
        <SidebarFixedButton
          v-if="!collapse && showFixedButton"
          v-model:collapse="collapse"
          v-model:expand-on-hover="expandOnHover"
          v-model:expand-on-hovering="expandOnHovering"
        />
      </slot>
    </SidebarFooter>

    <div
      v-if="showDragBar"
      data-layout-region="sidebar-resize-handle"
      role="separator"
      aria-orientation="vertical"
      class="absolute inset-y-0 right-0 z-30 w-1.5 cursor-col-resize transition-colors hover:bg-primary/50"
      :class="dragApi.isDragging && 'bg-primary'"
      @mousedown="handleDragSidebar"
    ></div>

    <div
      v-if="dragApi.isDragging"
      data-layout-region="sidebar-ghost-sash"
      :style="{
        transform: `translate3d(${dragApi.ghostOffsetX ?? 0}px, 0, 0)`,
      }"
      class="pointer-events-none absolute inset-y-0 right-0 z-40 w-0.5 bg-primary will-change-transform"
    ></div>
  </Sidebar>
</template>

<script setup lang="ts">
import type { WorkbenchService } from '../types';

import { computed, onMounted, onUnmounted } from 'vue';

import { SidebarProvider, TooltipProvider } from '@operon-core/shadcn-ui';

import {
  provideWorkbenchService,
  useOptionalWorkbenchService,
} from '../context/workbench-context';

interface Props {
  commandCenterVisible?: boolean;
  enableKeyboardShortcut?: boolean;
  hasSidebar?: boolean;
  isDesktop?: boolean;
  isMobile?: boolean;
  sidebarWidthIcon?: string;
  sidebarWidthMobile?: string;
  statusbarHeight?: number;
  titlebarHeight?: number;
  titlebarVisible?: boolean;
}

defineOptions({
  name: 'WorkbenchShell',
});

const props = withDefaults(defineProps<Props>(), {
  commandCenterVisible: true,
  enableKeyboardShortcut: true,
  hasSidebar: true,
  isDesktop: false,
  isMobile: false,
  sidebarWidthIcon: '48px',
  sidebarWidthMobile: '280px',
  statusbarHeight: 24,
  titlebarHeight: 36,
  titlebarVisible: true,
});

const existingWorkbench = useOptionalWorkbenchService();
const workbench: WorkbenchService =
  existingWorkbench ??
  provideWorkbenchService({
    commandCenterVisible: () => props.commandCenterVisible,
    hasSidebar: () => props.hasSidebar,
    isDesktop: () => props.isDesktop,
    isMobile: () => props.isMobile,
    titlebarVisible: () => props.titlebarVisible,
  });

const cssVars = computed(() => {
  const ctx = workbench.contextKeys.value;
  let sidebarWidthVar = '0px';
  if (ctx.sidebarVisible) {
    sidebarWidthVar = ctx.sidebarCollapsed
      ? props.sidebarWidthIcon
      : `${workbench.sidebarWidth.value}px`;
  }

  return {
    '--workbench-sidebar-width': sidebarWidthVar,
    '--workbench-statusbar-height': ctx.statusBarVisible
      ? `${props.statusbarHeight}px`
      : '0px',
    '--workbench-titlebar-height': ctx.titlebarVisible
      ? `${props.titlebarHeight}px`
      : '0px',
  };
});

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || target.isContentEditable;
}

function handleKeydown(event: KeyboardEvent) {
  if (!props.enableKeyboardShortcut) {
    return;
  }
  if (!workbench.contextKeys.value.canToggleSidebar) {
    return;
  }
  if (isEditableTarget(event.target)) {
    return;
  }
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    !event.altKey &&
    (event.key.toLowerCase() === 'b' || event.code === 'KeyB')
  ) {
    event.preventDefault();
    workbench.toggleSidebar();
  }
}

onMounted(() => {
  if (typeof window !== 'undefined' && props.enableKeyboardShortcut) {
    window.addEventListener('keydown', handleKeydown);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
});
</script>

<template>
  <TooltipProvider :delay-duration="0">
    <div
      data-layout-region="workbench-shell"
      :style="cssVars"
      class="grid h-full min-h-0 w-full grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-sidebar text-foreground"
    >
      <template v-if="workbench.contextKeys.value.titlebarVisible">
        <slot name="titlebar"></slot>
      </template>

      <div class="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <SidebarProvider
          :is-mobile="workbench.contextKeys.value.isMobile"
          :open="!workbench.contextKeys.value.sidebarCollapsed"
          :open-mobile="workbench.mobileDrawerOpen.value"
          :sidebar-width="`${workbench.sidebarWidth.value}px`"
          :sidebar-width-icon="sidebarWidthIcon"
          :sidebar-width-mobile="sidebarWidthMobile"
          @update:open-mobile="
            (value: boolean) => (workbench.mobileDrawerOpen.value = value)
          "
        >
          <slot name="sidebar"></slot>
          <slot name="editor"></slot>
        </SidebarProvider>
      </div>

      <template v-if="workbench.contextKeys.value.statusBarVisible">
        <slot name="statusbar"></slot>
      </template>

      <slot name="extra"></slot>
    </div>
  </TooltipProvider>
</template>

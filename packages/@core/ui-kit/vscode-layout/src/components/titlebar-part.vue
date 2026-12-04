<script setup lang="ts">
import type { Component } from 'vue';

import { computed } from 'vue';

import {
  Button,
  Separator,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@operon-core/shadcn-ui';

import {
  PanelBottom,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
} from '@lucide/vue';

import { useOptionalWorkbenchService } from '../context/workbench-context';

interface Props {
  customizeLayoutLabel?: string;
  showLayoutControls?: boolean;
  showSidebarToggle?: boolean;
  sidebarRailLabel?: string;
  sidebarToggleLabel?: string;
  statusBarToggleLabel?: string;
}

interface LayoutControlItem {
  active?: boolean;
  icon: Component;
  id: string;
  label: string;
  onClick: () => void;
  testId: string;
  visible: boolean;
}

defineOptions({
  name: 'TitleBarPart',
});

const props = withDefaults(defineProps<Props>(), {
  customizeLayoutLabel: 'Customize layout',
  showLayoutControls: true,
  showSidebarToggle: true,
  sidebarRailLabel: 'Toggle compact sidebar',
  sidebarToggleLabel: 'Toggle primary side bar',
  statusBarToggleLabel: 'Toggle status bar',
});

const emit = defineEmits<{
  customizeLayout: [];
}>();

const workbench = useOptionalWorkbenchService();

const visibleLayoutControls = computed<LayoutControlItem[]>(() => {
  if (!props.showLayoutControls) {
    return [];
  }

  const ctx = workbench?.contextKeys.value;
  const items: LayoutControlItem[] = [
    {
      active: ctx?.sidebarVisible,
      icon: PanelLeft,
      id: 'sidebar-visibility',
      label: props.sidebarToggleLabel,
      onClick: () => workbench?.toggleSidebar(),
      testId: 'workbench-sidebar-toggle',
      visible: Boolean(props.showSidebarToggle && ctx?.canToggleSidebar),
    },
    {
      active: ctx?.sidebarCollapsed,
      icon: ctx?.sidebarCollapsed ? PanelLeftOpen : PanelLeftClose,
      id: 'sidebar-rail',
      label: props.sidebarRailLabel,
      onClick: () =>
        workbench?.setSidebarMode(ctx?.sidebarCollapsed ? 'expanded' : 'rail'),
      testId: 'workbench-sidebar-rail-toggle',
      visible: Boolean(
        ctx?.canToggleSidebar && ctx?.sidebarVisible && !ctx?.isMobile,
      ),
    },
    {
      active: ctx?.statusBarVisible,
      icon: PanelBottom,
      id: 'statusbar-visibility',
      label: props.statusBarToggleLabel,
      onClick: () => workbench?.toggleStatusBar(),
      testId: 'workbench-statusbar-toggle',
      visible: Boolean(workbench),
    },
    {
      icon: SlidersHorizontal,
      id: 'customize-layout',
      label: props.customizeLayoutLabel,
      onClick: () => emit('customizeLayout'),
      testId: 'workbench-customize-layout',
      visible: true,
    },
  ];

  return items.filter((item) => item.visible);
});
</script>

<template>
  <TooltipProvider :delay-duration="400">
    <header
      data-layout-region="workbench-titlebar"
      data-tauri-drag-region
      class="flex h-9 shrink-0 items-center gap-2 border-b border-border/60 bg-sidebar px-2 text-xs select-none [contain:layout_style]"
    >
      <div class="no-drag flex shrink-0 items-center gap-1" @dblclick.stop>
        <slot name="left"></slot>
      </div>

      <div class="flex min-w-0 flex-1 items-center" data-tauri-drag-region>
        <div class="h-full min-w-2 flex-1" data-tauri-drag-region></div>
        <div
          v-if="$slots.center"
          class="no-drag flex min-w-0 justify-center"
          @dblclick.stop
        >
          <slot name="center"></slot>
        </div>
        <div class="h-full min-w-2 flex-1" data-tauri-drag-region></div>
      </div>

      <div class="no-drag flex shrink-0 items-center gap-1" @dblclick.stop>
        <div
          v-if="visibleLayoutControls.length > 0"
          data-layout-region="workbench-layout-controls"
          class="flex items-center gap-0.5"
        >
          <Tooltip v-for="item in visibleLayoutControls" :key="item.id">
            <TooltipTrigger as-child>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                :data-testid="item.testId"
                :aria-label="item.label"
                :aria-pressed="item.active"
                :class="
                  item.active
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="item.onClick"
              >
                <component :is="item.icon" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {{ item.label }}
            </TooltipContent>
          </Tooltip>
        </div>

        <Separator
          v-if="visibleLayoutControls.length > 0 && $slots.right"
          orientation="vertical"
          class="mx-0.5 h-4"
        />

        <slot name="right"></slot>

        <template v-if="$slots['window-controls']">
          <Separator orientation="vertical" class="mx-1 h-4" />
          <slot name="window-controls"></slot>
        </template>
      </div>
    </header>
  </TooltipProvider>
</template>

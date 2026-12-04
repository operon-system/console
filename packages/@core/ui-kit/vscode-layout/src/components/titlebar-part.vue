<script setup lang="ts">
import { Separator, TooltipProvider } from '@operon-core/shadcn-ui';

import { PanelLeft, PanelRight } from '@lucide/vue';

import { useOptionalWorkbenchService } from '../context/workbench-context';
import TitlebarToggleButton from './titlebar-toggle-button.vue';

interface Props {
  auxiliaryToggleLabel?: string;
  showAuxiliaryToggle?: boolean;
  showLayoutControls?: boolean;
  showSidebarToggle?: boolean;
  sidebarToggleLabel?: string;
}

defineOptions({
  name: 'TitleBarPart',
});

withDefaults(defineProps<Props>(), {
  auxiliaryToggleLabel: 'Toggle secondary side bar (Ctrl+Alt+B)',
  showAuxiliaryToggle: true,
  showLayoutControls: true,
  showSidebarToggle: true,
  sidebarToggleLabel: 'Toggle primary side bar (Ctrl+B)',
});

const workbench = useOptionalWorkbenchService();
</script>

<template>
  <TooltipProvider :delay-duration="400">
    <header
      data-layout-region="workbench-titlebar"
      data-tauri-drag-region
      class="flex h-9 shrink-0 items-center gap-2 border-b border-border/60 bg-sidebar px-2 text-[13px] select-none [contain:layout_style]"
    >
      <div class="no-drag flex shrink-0 items-center gap-1" @dblclick.stop>
        <slot name="left-brand"></slot>

        <TitlebarToggleButton
          v-if="
            showLayoutControls &&
            showSidebarToggle &&
            workbench?.contextKeys.value.canToggleSidebar
          "
          :active="workbench.contextKeys.value.sidebarVisible"
          :icon="PanelLeft"
          :label="sidebarToggleLabel"
          test-id="workbench-sidebar-toggle"
          @click="workbench.toggleSidebar()"
        />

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
          v-if="
            showLayoutControls &&
            showAuxiliaryToggle &&
            workbench?.contextKeys.value.canToggleAuxiliary
          "
          data-layout-region="workbench-layout-controls"
          class="flex items-center gap-0.5"
        >
          <TitlebarToggleButton
            :active="workbench.contextKeys.value.auxiliaryVisible"
            :icon="PanelRight"
            :label="auxiliaryToggleLabel"
            test-id="workbench-auxiliary-toggle"
            @click="workbench.toggleAuxiliary()"
          />
        </div>

        <Separator
          v-if="
            showLayoutControls &&
            showAuxiliaryToggle &&
            workbench?.contextKeys.value.canToggleAuxiliary &&
            $slots.right
          "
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

<script setup lang="ts">
import { Separator } from '@operon-core/shadcn-ui';

import { PanelBottom, PanelLeft, PanelRight } from '@lucide/vue';

import { useOptionalWorkbenchService } from '../context/workbench-context';
import TitlebarToggleButton from './titlebar-toggle-button.vue';

interface Props {
  auxiliaryToggleLabel?: string;
  panelToggleLabel?: string;
  showAuxiliaryToggle?: boolean;
  showLayoutControls?: boolean;
  showPanelToggle?: boolean;
  showSidebarToggle?: boolean;
  sidebarToggleLabel?: string;
}

defineOptions({
  name: 'TitleBarPart',
});

withDefaults(defineProps<Props>(), {
  auxiliaryToggleLabel: 'Toggle secondary side bar (Ctrl+Alt+B)',
  panelToggleLabel: 'Toggle panel (Ctrl+J)',
  showAuxiliaryToggle: true,
  showLayoutControls: true,
  showPanelToggle: true,
  showSidebarToggle: true,
  sidebarToggleLabel: 'Toggle primary side bar (Ctrl+B)',
});

const workbench = useOptionalWorkbenchService();
</script>

<template>
  <header
    data-layout-region="workbench-titlebar"
    data-tauri-drag-region
    class="flex h-[calc(var(--workbench-titlebar-height,2.25rem)+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b border-border/60 bg-sidebar px-2 pt-[env(safe-area-inset-top)] text-[13px] select-none [contain:layout_style]"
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
        class="no-drag flex min-w-0 max-w-full justify-center"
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
          ((showPanelToggle && workbench?.contextKeys.value.canTogglePanel) ||
            (showAuxiliaryToggle &&
              workbench?.contextKeys.value.canToggleAuxiliary))
        "
        data-layout-region="workbench-layout-controls"
        class="hidden items-center gap-0.5 md:flex"
      >
        <TitlebarToggleButton
          v-if="
            showPanelToggle && workbench?.contextKeys.value.canTogglePanel
          "
          :active="workbench.contextKeys.value.panelVisible"
          :icon="PanelBottom"
          :label="panelToggleLabel"
          test-id="workbench-panel-toggle"
          @click="workbench.togglePanel()"
        />
        <TitlebarToggleButton
          v-if="
            showAuxiliaryToggle &&
            workbench?.contextKeys.value.canToggleAuxiliary
          "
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
          ((showPanelToggle && workbench?.contextKeys.value.canTogglePanel) ||
            (showAuxiliaryToggle &&
              workbench?.contextKeys.value.canToggleAuxiliary)) &&
          $slots.right
        "
        orientation="vertical"
        class="mx-0.5 hidden h-4 md:block"
      />

      <slot name="right"></slot>

      <template v-if="$slots['window-controls']">
        <Separator orientation="vertical" class="mx-1 h-4" />
        <slot name="window-controls"></slot>
      </template>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue';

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

const props = withDefaults(defineProps<Props>(), {
  auxiliaryToggleLabel: 'Toggle secondary side bar (Ctrl+Alt+B)',
  panelToggleLabel: 'Toggle panel (Ctrl+J)',
  showAuxiliaryToggle: true,
  showLayoutControls: true,
  showPanelToggle: true,
  showSidebarToggle: true,
  sidebarToggleLabel: 'Toggle primary side bar (Ctrl+B)',
});

const workbench = useOptionalWorkbenchService();

const canShowSidebar = computed(
  () =>
    props.showLayoutControls &&
    props.showSidebarToggle &&
    Boolean(workbench?.contextKeys.value.canToggleSidebar),
);
const canShowPanel = computed(
  () =>
    props.showLayoutControls &&
    props.showPanelToggle &&
    Boolean(workbench?.contextKeys.value.canTogglePanel),
);
const canShowAuxiliary = computed(
  () =>
    props.showLayoutControls &&
    props.showAuxiliaryToggle &&
    Boolean(workbench?.contextKeys.value.canToggleAuxiliary),
);
const hasLayoutControls = computed(
  () => canShowSidebar.value || canShowPanel.value || canShowAuxiliary.value,
);
</script>

<template>
  <header
    data-layout-region="workbench-titlebar"
    data-tauri-drag-region
    class="flex h-[calc(var(--workbench-titlebar-height,2.25rem)+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b border-border/60 bg-sidebar px-2 pt-[env(safe-area-inset-top)] text-[13px] select-none [contain:layout_style]"
  >
    <div class="no-drag flex shrink-0 items-center gap-1" @dblclick.stop>
      <slot name="left-brand"></slot>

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
        v-if="hasLayoutControls"
        data-layout-region="workbench-layout-controls"
        class="flex items-center gap-0.5"
      >
        <TitlebarToggleButton
          v-if="canShowSidebar && workbench"
          :active="workbench.contextKeys.value.sidebarVisible"
          :icon="PanelLeft"
          :label="sidebarToggleLabel"
          test-id="workbench-sidebar-toggle"
          @click="workbench.toggleSidebar()"
        />
        <div
          v-if="canShowPanel || canShowAuxiliary"
          class="hidden items-center gap-0.5 md:flex"
        >
          <TitlebarToggleButton
            v-if="canShowPanel && workbench"
            :active="workbench.contextKeys.value.panelVisible"
            :icon="PanelBottom"
            :label="panelToggleLabel"
            test-id="workbench-panel-toggle"
            @click="workbench.togglePanel()"
          />
          <TitlebarToggleButton
            v-if="canShowAuxiliary && workbench"
            :active="workbench.contextKeys.value.auxiliaryVisible"
            :icon="PanelRight"
            :label="auxiliaryToggleLabel"
            test-id="workbench-auxiliary-toggle"
            @click="workbench.toggleAuxiliary()"
          />
        </div>
      </div>

      <Separator
        v-if="hasLayoutControls && $slots.right"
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
</template>

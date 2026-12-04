<script setup lang="ts">
import { Button, Separator } from '@operon-core/shadcn-ui';

import { PanelLeft } from '@lucide/vue';

import { useOptionalWorkbenchService } from '../context/workbench-context';

interface Props {
  showSidebarToggle?: boolean;
  sidebarToggleLabel?: string;
}

defineOptions({
  name: 'TitleBarPart',
});

withDefaults(defineProps<Props>(), {
  showSidebarToggle: true,
  sidebarToggleLabel: 'Toggle sidebar',
});

const workbench = useOptionalWorkbenchService();
</script>

<template>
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
      <Button
        v-if="
          showSidebarToggle && workbench?.contextKeys.value.canToggleSidebar
        "
        type="button"
        variant="ghost"
        size="icon-xs"
        data-testid="workbench-sidebar-toggle"
        :title="sidebarToggleLabel"
        :aria-label="sidebarToggleLabel"
        :aria-pressed="workbench.contextKeys.value.sidebarVisible"
        @click="workbench.toggleSidebar()"
      >
        <PanelLeft />
      </Button>
      <slot name="right"></slot>
      <template v-if="$slots['window-controls']">
        <Separator orientation="vertical" class="mx-1 h-4" />
        <slot name="window-controls"></slot>
      </template>
    </div>
  </header>
</template>

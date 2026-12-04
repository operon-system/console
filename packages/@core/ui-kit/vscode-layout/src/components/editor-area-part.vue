<script setup lang="ts">
import { SidebarInset } from '@operon-core/shadcn-ui';
import {
  ELEMENT_ID_LAYOUT_SCROLL,
  ELEMENT_ID_MAIN_CONTENT,
} from '@operon-core/shared/constants';

defineOptions({
  name: 'EditorAreaPart',
});
</script>

<template>
  <SidebarInset
    data-layout-region="workbench-editor-area"
    class="[contain:layout_style] in-data-[workbench-resizing=true]:pointer-events-none"
  >
    <div
      v-if="$slots.tabbar"
      data-layout-region="workbench-tabbar"
      class="shrink-0 border-b border-border/60 bg-background"
    >
      <slot name="tabbar"></slot>
    </div>

    <div
      :id="ELEMENT_ID_LAYOUT_SCROLL"
      data-layout-region="workbench-scrollport"
      class="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]"
    >
      <main
        :id="ELEMENT_ID_MAIN_CONTENT"
        class="relative flex min-h-0 min-w-0 flex-1 flex-col [contain:layout_style]"
      >
        <slot name="overlay"></slot>
        <slot></slot>
      </main>
    </div>
  </SidebarInset>
</template>

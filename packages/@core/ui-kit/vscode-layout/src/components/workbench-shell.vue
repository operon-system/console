<script setup lang="ts">
import type { WorkbenchService } from '../types';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

import {
  Button,
  SidebarProvider,
  TooltipProvider,
} from '@operon-core/shadcn-ui';

import { X } from '@lucide/vue';

import {
  provideWorkbenchService,
  useOptionalWorkbenchService,
} from '../context/workbench-context';

interface Props {
  commandCenterVisible?: boolean;
  enableKeyboardShortcut?: boolean;
  hasAuxiliary?: boolean;
  hasPanel?: boolean;
  hasSidebar?: boolean;
  isDesktop?: boolean;
  isMobile?: boolean;
  sidebarWidthIcon?: string;
  sidebarWidthMobile?: string;
  statusbarHeight?: number;
  titlebarHeight?: number;
  titlebarVisible?: boolean;
  zenExitActionLabel?: string;
  zenExitArmedHint?: string;
  zenExitHint?: string;
}

defineOptions({
  name: 'WorkbenchShell',
});

const props = withDefaults(defineProps<Props>(), {
  commandCenterVisible: true,
  enableKeyboardShortcut: true,
  hasAuxiliary: true,
  hasPanel: true,
  hasSidebar: true,
  isDesktop: false,
  isMobile: false,
  sidebarWidthIcon: '48px',
  sidebarWidthMobile: '280px',
  statusbarHeight: 28,
  titlebarHeight: 36,
  titlebarVisible: true,
  zenExitActionLabel: 'Exit',
  zenExitArmedHint: 'Press Esc again to exit Zen Mode',
  zenExitHint: 'Zen Mode · Press Esc twice to exit',
});

const existingWorkbench = useOptionalWorkbenchService();
const workbench: WorkbenchService =
  existingWorkbench ??
  provideWorkbenchService({
    commandCenterVisible: () => props.commandCenterVisible,
    hasAuxiliary: () => props.hasAuxiliary,
    hasPanel: () => props.hasPanel,
    hasSidebar: () => props.hasSidebar,
    isDesktop: () => props.isDesktop,
    isMobile: () => props.isMobile,
    titlebarVisible: () => props.titlebarVisible,
  });

const zenHintVisible = ref(false);
const zenHintArmed = ref(false);
let zenHintHideTimer: null | ReturnType<typeof setTimeout> = null;
let zenArmResetTimer: null | ReturnType<typeof setTimeout> = null;

function clearZenTimers() {
  if (zenHintHideTimer) {
    clearTimeout(zenHintHideTimer);
    zenHintHideTimer = null;
  }
  if (zenArmResetTimer) {
    clearTimeout(zenArmResetTimer);
    zenArmResetTimer = null;
  }
}

function showZenHintTemporarily(durationMs = 4000) {
  if (zenHintHideTimer) {
    clearTimeout(zenHintHideTimer);
  }
  zenHintVisible.value = true;
  zenHintHideTimer = setTimeout(() => {
    zenHintVisible.value = false;
    zenHintArmed.value = false;
    zenHintHideTimer = null;
  }, durationMs);
}

function exitZenMode() {
  clearZenTimers();
  zenHintVisible.value = false;
  zenHintArmed.value = false;
  if (workbench.contextKeys.value.inZenMode) {
    workbench.toggleZenMode();
  }
}

watch(
  () => workbench.contextKeys.value.inZenMode,
  (active) => {
    clearZenTimers();
    zenHintArmed.value = false;
    if (active) {
      showZenHintTemporarily(4000);
    } else {
      zenHintVisible.value = false;
    }
  },
  { immediate: true },
);

const cssVars = computed(() => {
  const ctx = workbench.contextKeys.value;
  let sidebarWidthVar = '0px';
  if (ctx.sidebarVisible) {
    sidebarWidthVar = ctx.sidebarCollapsed
      ? props.sidebarWidthIcon
      : `${workbench.sidebarWidth.value}px`;
  }

  return {
    '--workbench-auxiliary-width': ctx.auxiliaryVisible
      ? `${workbench.auxiliaryWidth.value}px`
      : '0px',
    '--workbench-panel-height': ctx.panelVisible
      ? `${workbench.panelHeight.value}px`
      : '0px',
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

  // Ctrl+` (Cmd+` on macOS) toggles the bottom panel on the Terminal tab even inside terminal inputs.
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    !event.altKey &&
    (event.code === 'Backquote' || event.key === '`') &&
    workbench.contextKeys.value.canTogglePanel
  ) {
    event.preventDefault();
    if (
      workbench.contextKeys.value.panelVisible &&
      workbench.activePanelTab.value === 'terminal'
    ) {
      workbench.togglePanel();
    } else {
      workbench.openPanel('terminal');
    }
    return;
  }

  if (isEditableTarget(event.target)) {
    return;
  }

  if (
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    !event.altKey &&
    (event.key.toLowerCase() === 'j' || event.code === 'KeyJ') &&
    workbench.contextKeys.value.canTogglePanel
  ) {
    event.preventDefault();
    workbench.togglePanel();
    return;
  }

  if (
    event.key === 'Escape' &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.shiftKey &&
    workbench.contextKeys.value.inZenMode
  ) {
    if (zenHintArmed.value) {
      event.preventDefault();
      exitZenMode();
      return;
    }

    zenHintArmed.value = true;
    showZenHintTemporarily(1800);
    if (zenArmResetTimer) {
      clearTimeout(zenArmResetTimer);
    }
    zenArmResetTimer = setTimeout(() => {
      zenHintArmed.value = false;
      zenArmResetTimer = null;
    }, 800);
    return;
  }

  if (
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    (event.key.toLowerCase() === 'b' || event.code === 'KeyB')
  ) {
    if (event.altKey && workbench.contextKeys.value.canToggleAuxiliary) {
      event.preventDefault();
      workbench.toggleAuxiliary();
      return;
    }
    if (!event.altKey && workbench.contextKeys.value.canToggleSidebar) {
      event.preventDefault();
      workbench.toggleSidebar();
    }
  }
}

onMounted(() => {
  if (typeof window !== 'undefined' && props.enableKeyboardShortcut) {
    window.addEventListener('keydown', handleKeydown);
  }
});

onUnmounted(() => {
  clearZenTimers();
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown);
  }
});
</script>

<template>
  <TooltipProvider :delay-duration="400">
    <div
      data-layout-region="workbench-shell"
      :style="cssVars"
      class="relative grid h-full min-h-0 w-full grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-sidebar text-foreground"
    >
      <template v-if="workbench.contextKeys.value.titlebarVisible">
        <slot name="titlebar"></slot>
      </template>

      <div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div
          v-show="!workbench.contextKeys.value.panelMaximized"
          class="flex min-h-0 min-w-0 flex-1 overflow-hidden"
        >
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
            <div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <slot name="editor"></slot>
            </div>
          </SidebarProvider>
          <slot name="auxiliary"></slot>
        </div>
        <slot name="panel"></slot>
      </div>

      <template v-if="workbench.contextKeys.value.statusBarVisible">
        <slot name="statusbar"></slot>
      </template>

      <div
        v-if="workbench.contextKeys.value.inZenMode"
        class="fixed top-0 left-1/2 z-50 h-2.5 w-48 -translate-x-1/2"
        @mouseenter="showZenHintTemporarily(2500)"
      ></div>

      <div
        v-if="workbench.contextKeys.value.inZenMode && zenHintVisible"
        data-layout-region="workbench-zen-hint"
        data-testid="workbench-zen-hint"
        role="status"
        aria-live="polite"
        class="fixed top-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-popover/95 px-3 py-1 text-xs text-popover-foreground shadow-md backdrop-blur-xs"
      >
        <span class="whitespace-nowrap">
          {{ zenHintArmed ? zenExitArmedHint : zenExitHint }}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          data-testid="workbench-zen-exit"
          :aria-label="zenExitActionLabel"
          @click="exitZenMode"
        >
          <X data-icon="inline-start" />
          <span>{{ zenExitActionLabel }}</span>
        </Button>
      </div>

      <slot name="extra"></slot>
    </div>
  </TooltipProvider>
</template>

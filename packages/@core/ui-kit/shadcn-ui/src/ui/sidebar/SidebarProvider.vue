<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed, ref, watch } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { useEventListener } from '@vueuse/core';

import { TooltipProvider } from '../tooltip';
import {
  provideSidebarContext,
  SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_ICON,
  SIDEBAR_WIDTH_MOBILE,
} from './utils';

interface SidebarProviderProps {
  class?: HTMLAttributes['class'];
  defaultOpen?: boolean;
  isMobile?: boolean;
  keyboardShortcut?: boolean;
  open?: boolean;
  openMobile?: boolean;
  sidebarWidth?: string;
  sidebarWidthIcon?: string;
  sidebarWidthMobile?: string;
}

const props = withDefaults(defineProps<SidebarProviderProps>(), {
  defaultOpen: true,
  isMobile: false,
  keyboardShortcut: false,
  open: undefined,
  openMobile: undefined,
  sidebarWidth: SIDEBAR_WIDTH,
  sidebarWidthIcon: SIDEBAR_WIDTH_ICON,
  sidebarWidthMobile: SIDEBAR_WIDTH_MOBILE,
});

const emit = defineEmits<{
  'update:open': [value: boolean];
  'update:openMobile': [value: boolean];
}>();

const internalOpen = ref(props.defaultOpen);
const internalOpenMobile = ref(false);

const resolvedOpen = computed(() => props.open ?? internalOpen.value);
const resolvedIsMobile = computed(() => props.isMobile);

watch(
  () => props.openMobile,
  (val) => {
    if (val !== undefined) {
      internalOpenMobile.value = val;
    }
  },
  { immediate: true },
);

function setOpen(value: boolean) {
  internalOpen.value = value;
  emit('update:open', value);
}

function setOpenMobile(value: boolean) {
  internalOpenMobile.value = value;
  emit('update:openMobile', value);
}

function toggleSidebar() {
  if (resolvedIsMobile.value) {
    setOpenMobile(!internalOpenMobile.value);
    return;
  }
  setOpen(!resolvedOpen.value);
}

if (props.keyboardShortcut && typeof window !== 'undefined') {
  useEventListener(window, 'keydown', (event: KeyboardEvent) => {
    if (event.key === 'b' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      toggleSidebar();
    }
  });
}

const state = computed(() =>
  resolvedOpen.value ? ('expanded' as const) : ('collapsed' as const),
);

provideSidebarContext({
  isMobile: resolvedIsMobile,
  open: resolvedOpen,
  openMobile: internalOpenMobile,
  setOpen,
  setOpenMobile,
  sidebarWidthMobile: computed(() => props.sidebarWidthMobile),
  state,
  toggleSidebar,
});
</script>

<template>
  <TooltipProvider :delay-duration="0">
    <div
      data-slot="sidebar-wrapper"
      :style="{
        '--sidebar-width': sidebarWidth,
        '--sidebar-width-icon': sidebarWidthIcon,
        '--sidebar-width-mobile': sidebarWidthMobile,
      }"
      :class="
        cn(
          'group/sidebar-wrapper flex h-full min-h-0 w-full min-w-0 has-data-[variant=inset]:bg-sidebar',
          props.class,
        )
      "
    >
      <slot></slot>
    </div>
  </TooltipProvider>
</template>

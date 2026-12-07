<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import type { SidebarCollapsible, SidebarVariant } from './utils';

import { computed, ref } from 'vue';

import { cn } from '@operon-core/shared/utils';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../sheet';
import { useOptionalSidebar, SIDEBAR_WIDTH_MOBILE } from './utils';

interface SidebarProps {
  class?: HTMLAttributes['class'];
  collapsible?: SidebarCollapsible;
  containerClass?: HTMLAttributes['class'];
  /** Disable width transitions (e.g. while pointer-dragging resize rail). */
  disableTransition?: boolean;
  /** Snap sidebar gap width in 1 frame without animating content reflow. */
  discreteResize?: boolean;
  isMobile?: boolean;
  open?: boolean;
  openMobile?: boolean;
  overlayExpanded?: boolean;
  side?: 'left' | 'right';
  theme?: string;
  variant?: SidebarVariant;
  widthOverride?: string;
  zIndex?: number;
}

defineOptions({
  inheritAttrs: false,
});

const props = withDefaults(defineProps<SidebarProps>(), {
  collapsible: 'offcanvas',
  disableTransition: false,
  discreteResize: false,
  isMobile: undefined,
  open: undefined,
  openMobile: undefined,
  overlayExpanded: false,
  side: 'left',
  theme: undefined,
  variant: 'sidebar',
  widthOverride: undefined,
  zIndex: undefined,
});

const emit = defineEmits<{
  'update:openMobile': [value: boolean];
}>();

const context = useOptionalSidebar();
const localOpenMobile = ref(false);

const resolvedIsMobile = computed(
  () => props.isMobile ?? context?.isMobile.value ?? false,
);
const resolvedOpen = computed(() => props.open ?? context?.open.value ?? true);
const resolvedOpenMobile = computed(
  () => props.openMobile ?? context?.openMobile.value ?? localOpenMobile.value,
);

/**
 * The mobile `<Sheet>` teleports to `body`, so `--sidebar-width-mobile`
 * declared on the provider wrapper is out of scope. Resolve the width from
 * context and apply it inline instead of relying on the CSS variable.
 */
const mobileWidth = computed(
  () =>
    props.widthOverride ??
    context?.sidebarWidthMobile.value ??
    SIDEBAR_WIDTH_MOBILE,
);

function handleUpdateOpenMobile(value: boolean) {
  localOpenMobile.value = value;
  context?.setOpenMobile(value);
  emit('update:openMobile', value);
}

const dataState = computed(() => {
  if (props.collapsible === 'none') {
    return 'expanded' as const;
  }
  return resolvedOpen.value ? ('expanded' as const) : ('collapsed' as const);
});

const isInsetOrFloating = computed(
  () => props.variant === 'floating' || props.variant === 'inset',
);

const gapWidthClass = computed(() => {
  if (props.collapsible === 'offcanvas') {
    return 'group-data-[collapsible=offcanvas]:w-0';
  }
  if (props.collapsible === 'icon') {
    return isInsetOrFloating.value
      ? 'group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+var(--spacing)*4)]'
      : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon)';
  }
  return '';
});

const containerWidthClass = computed(() => {
  if (props.collapsible === 'icon' && !props.overlayExpanded) {
    return isInsetOrFloating.value
      ? 'group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+var(--spacing)*4+2px)]'
      : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon)';
  }
  return '';
});
</script>

<template>
  <aside
    v-if="collapsible === 'none'"
    data-slot="sidebar"
    :data-variant="variant"
    :class="
      cn(
        'flex h-full w-(--sidebar-width) shrink-0 flex-col bg-sidebar text-sidebar-foreground',
        theme,
        props.class,
      )
    "
    v-bind="$attrs"
  >
    <slot></slot>
  </aside>

  <Sheet
    v-else-if="resolvedIsMobile"
    :open="resolvedOpenMobile"
    @update:open="handleUpdateOpenMobile"
  >
    <SheetContent
      data-sidebar="sidebar"
      data-slot="sidebar"
      data-mobile="true"
      :side="side"
      :show-close-button="false"
      :z-index="zIndex"
      class="bg-sidebar p-0 text-sidebar-foreground [&>button]:hidden"
      :class="[theme, props.class]"
      :style="{ width: mobileWidth }"
    >
      <SheetHeader class="sr-only">
        <SheetTitle>Sidebar</SheetTitle>
        <SheetDescription>Displays the mobile sidebar.</SheetDescription>
      </SheetHeader>
      <aside class="flex h-full w-full flex-col" v-bind="$attrs">
        <slot></slot>
      </aside>
    </SheetContent>
  </Sheet>

  <div
    v-else
    class="group peer relative h-full shrink-0 text-sidebar-foreground"
    :style="widthOverride ? { '--sidebar-width': widthOverride } : undefined"
    :data-state="dataState"
    :data-collapsible="dataState === 'collapsed' ? collapsible : ''"
    :data-variant="variant"
    :data-side="side"
    data-slot="sidebar"
  >
    <!-- Flow spacer reserving desktop layout width inside flex row -->
    <div
      data-slot="sidebar-gap"
      :class="
        cn(
          'relative h-full w-(--sidebar-width) bg-transparent',
          !discreteResize && !disableTransition
            ? 'transition-[width] duration-200 ease-linear'
            : 'transition-none',
          'group-data-[side=right]:rotate-180',
          gapWidthClass,
        )
      "
    ></div>

    <!-- Visual sidebar container aligned to the reserved rail -->
    <aside
      data-slot="sidebar-container"
      :class="
        cn(
          'absolute inset-y-0 z-20 flex h-full w-(--sidebar-width) flex-col [contain:layout_style]',
          (!discreteResize || overlayExpanded) && !disableTransition
            ? 'transition-[left,right,width] duration-200 ease-linear'
            : 'transition-none',
          side === 'left'
            ? 'left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]'
            : 'right-0 group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]',
          variant === 'floating' || variant === 'inset'
            ? 'p-2'
            : 'group-data-[side=left]:border-r group-data-[side=right]:border-l border-sidebar-border',
          containerWidthClass,
          overlayExpanded && dataState === 'collapsed' ? 'z-30 shadow-xl' : '',
          containerClass,
          props.class,
        )
      "
      v-bind="$attrs"
    >
      <div
        data-sidebar="sidebar"
        data-slot="sidebar-inner"
        :class="
          cn(
            'flex h-full w-full flex-col bg-sidebar text-sidebar-foreground',
            variant === 'floating' &&
              'rounded-lg border border-sidebar-border shadow-sm',
            theme,
          )
        "
      >
        <slot></slot>
      </div>
    </aside>
  </div>
</template>

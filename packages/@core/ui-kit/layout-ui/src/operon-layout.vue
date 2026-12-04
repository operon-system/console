<script setup lang="ts">
import type { OperonLayoutProps } from './operon-layout';

import { computed, ref, watch } from 'vue';

import {
  useLayoutFooterStyle,
  useLayoutHeaderStyle,
  useLayoutViewportHeight,
} from '@operon-core/composables';
import { SidebarInset, SidebarProvider } from '@operon-core/shadcn-ui';
import {
  ELEMENT_ID_LAYOUT_SCROLL,
  ELEMENT_ID_MAIN_CONTENT,
} from '@operon-core/shared/constants';
import { cn } from '@operon-core/shared/utils';

import {
  LayoutContent,
  LayoutFooter,
  LayoutHeader,
  LayoutSidebar,
  LayoutTabbar,
} from './components';
import { useLayout } from './hooks/use-layout';

interface Props extends OperonLayoutProps {}

defineOptions({
  name: 'OperonAdminLayout',
});

const props = withDefaults(defineProps<Props>(), {
  contentCompact: 'wide',
  contentCompactWidth: 1200,
  contentPadding: 0,
  contentPaddingBottom: 0,
  contentPaddingLeft: 0,
  contentPaddingRight: 0,
  contentPaddingTop: 0,
  footerEnable: false,
  footerFixed: true,
  footerHeight: 32,
  headerHeight: 48,
  headerHidden: false,
  headerMode: 'fixed',
  headerTheme: 'light',
  headerToggleSidebarButton: true,
  headerVisible: true,
  isMobile: false,
  layout: 'sidebar-nav',
  sidebarCollapseShowTitle: false,
  sidebarCollapsedButton: true,
  sidebarDraggable: true,
  sidebarExtraCollapsedWidth: 80,
  sidebarFixedButton: true,
  sidebarHidden: false,
  sidebarTheme: 'dark',
  sidebarWidth: 210,
  sideCollapseWidth: 60,
  tabbarEnable: true,
  tabbarHeight: 38,
  zIndex: 20,
});

const emit = defineEmits<{ toggleSidebar: [] }>();

const sidebarCollapse = defineModel<boolean>('sidebarCollapse', {
  default: false,
});
const sidebarEnable = defineModel<boolean>('sidebarEnable', { default: true });
const sidebarExpandOnHovering = defineModel<boolean>(
  'sidebarExpandOnHovering',
  { default: false },
);
const sidebarExpandOnHover = defineModel<boolean>('sidebarExpandOnHover', {
  default: false,
});
const sidebarWidth = defineModel<number>('sidebarWidth', { default: 210 });

useLayoutViewportHeight();
const { setLayoutHeaderHeight } = useLayoutHeaderStyle();
const { setLayoutFooterHeight } = useLayoutFooterStyle();

const { currentLayout, isFullContent, isHeaderNav, isMixedNav } =
  useLayout(props);

const mobileSidebarOpen = ref(false);

const isHeaderVisible = computed(
  () => !isFullContent.value && props.headerVisible && !props.headerHidden,
);

const isContentFramed = computed(
  () => !props.isMobile && !isFullContent.value && props.headerVisible,
);

const isSideMode = computed(
  () =>
    currentLayout.value === 'mixed-nav' ||
    currentLayout.value === 'sidebar-nav' ||
    currentLayout.value === 'header-sidebar-nav',
);

const showSidebarRail = computed(() => {
  if (isFullContent.value) {
    return false;
  }
  if (props.isMobile) {
    return true;
  }
  return isSideMode.value && sidebarEnable.value && !props.sidebarHidden;
});

const collapsedWidthPx = computed(() => {
  return props.sidebarCollapseShowTitle
    ? props.sidebarExtraCollapsedWidth
    : props.sideCollapseWidth;
});

const effectiveSidebarModelCollapse = computed({
  get: () =>
    props.isMobile ? !mobileSidebarOpen.value : sidebarCollapse.value,
  set: (value: boolean) => {
    if (props.isMobile) {
      mobileSidebarOpen.value = !value;
      return;
    }
    sidebarCollapse.value = value;
  },
});

const headerPlacement = computed<'inset' | 'none' | 'scroll' | 'top'>(() => {
  if (!isHeaderVisible.value) {
    return 'none';
  }
  if (isMixedNav.value) {
    return 'top';
  }
  if (props.headerMode === 'static') {
    return 'scroll';
  }
  return isHeaderNav.value ? 'top' : 'inset';
});

const showTabbar = computed(() => !isFullContent.value && props.tabbarEnable);
const showFooter = computed(() => !isFullContent.value && props.footerEnable);

watch(
  [
    isHeaderVisible,
    showTabbar,
    () => props.headerHeight,
    () => props.tabbarHeight,
  ],
  ([headerOn, tabbarOn, hHeight, tHeight]) => {
    const totalHeader = (headerOn ? hHeight : 0) + (tabbarOn ? tHeight : 0);
    setLayoutHeaderHeight(totalHeader);
  },
  { immediate: true },
);

watch(
  [showFooter, () => props.footerHeight],
  ([footerOn, fHeight]) => {
    setLayoutFooterHeight(footerOn ? fHeight : 0);
  },
  { immediate: true },
);

watch(
  () => props.isMobile,
  (mobile) => {
    if (mobile) {
      mobileSidebarOpen.value = false;
    }
  },
  { immediate: true },
);

const headerProps = computed(() => ({
  bordered: headerPlacement.value !== 'top' || !isContentFramed.value,
  height: props.headerHeight,
  isMobile: props.isMobile,
  show: isHeaderVisible.value,
  showToggleButton:
    props.isMobile || (props.headerToggleSidebarButton && !isHeaderNav.value),
  theme: props.headerTheme,
}));

function handleHeaderToggle() {
  if (props.isMobile) {
    mobileSidebarOpen.value = !mobileSidebarOpen.value;
    return;
  }
  emit('toggleSidebar');
}

const insetFramedClasses = computed(() => {
  if (!isContentFramed.value) {
    return '';
  }
  if (headerPlacement.value === 'top') {
    const leftMargin = showSidebarRail.value ? 'ml-0' : 'ml-2';
    return `mb-2 mr-2 ${leftMargin} rounded-xl border border-border shadow-sm overflow-hidden`;
  }
  if (!showSidebarRail.value) {
    return 'm-2 rounded-xl border border-border shadow-sm overflow-hidden';
  }
  return '';
});
</script>

<template>
  <SidebarProvider
    :class="
      cn(
        'relative flex h-full min-h-0 w-full flex-col overflow-hidden',
        isContentFramed ? 'bg-sidebar' : 'bg-background-deep',
      )
    "
    :is-mobile="isMobile"
    :open="!effectiveSidebarModelCollapse"
    :open-mobile="isMobile && mobileSidebarOpen"
    :sidebar-width="`${sidebarWidth}px`"
    :sidebar-width-icon="`${collapsedWidthPx}px`"
    @update:open="
      (open) => {
        if (!isMobile) sidebarCollapse = !open;
      }
    "
    @update:open-mobile="
      (open) => {
        if (isMobile) mobileSidebarOpen = open;
      }
    "
  >
    <LayoutHeader
      v-if="headerPlacement === 'top'"
      v-bind="headerProps"
      @toggle-sidebar="handleHeaderToggle"
    >
      <slot name="header"></slot>
    </LayoutHeader>

    <div class="flex min-h-0 flex-1 overflow-hidden">
      <LayoutSidebar
        v-if="showSidebarRail"
        v-model:collapse="effectiveSidebarModelCollapse"
        v-model:expand-on-hover="sidebarExpandOnHover"
        v-model:expand-on-hovering="sidebarExpandOnHovering"
        v-model:width="sidebarWidth"
        :collapse-width="collapsedWidthPx"
        :draggable="sidebarDraggable"
        :is-mobile="isMobile"
        :show-collapse-button="sidebarCollapsedButton"
        :show-fixed-button="sidebarFixedButton"
        :theme="sidebarTheme"
        :variant="
          isContentFramed && headerPlacement !== 'top' ? 'inset' : 'sidebar'
        "
        :z-index="zIndex"
      >
        <template v-if="$slots['sidebar-header']" #header="{ collapsed }">
          <slot :collapsed="collapsed" name="sidebar-header"></slot>
        </template>

        <slot name="menu"></slot>

        <template v-if="$slots['sidebar-footer']" #footer="{ collapsed }">
          <slot :collapsed="collapsed" name="sidebar-footer"></slot>
        </template>
      </LayoutSidebar>

      <SidebarInset
        :class="cn('bg-background-deep', insetFramedClasses)"
        :inset="isContentFramed && headerPlacement !== 'top'"
      >
        <LayoutHeader
          v-if="headerPlacement === 'inset'"
          v-bind="headerProps"
          @toggle-sidebar="handleHeaderToggle"
        >
          <slot name="header"></slot>
        </LayoutHeader>

        <LayoutTabbar v-if="showTabbar" :height="tabbarHeight">
          <slot name="tabbar"></slot>
        </LayoutTabbar>

        <div
          :id="ELEMENT_ID_LAYOUT_SCROLL"
          data-layout-region="scroll"
          class="operon-layout-scroll flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto"
        >
          <LayoutHeader
            v-if="headerPlacement === 'scroll'"
            v-bind="headerProps"
            @toggle-sidebar="handleHeaderToggle"
          >
            <slot name="header"></slot>
          </LayoutHeader>

          <LayoutContent
            :id="ELEMENT_ID_MAIN_CONTENT"
            :content-compact="contentCompact"
            :content-compact-width="contentCompactWidth"
            :padding="contentPadding"
            :padding-bottom="contentPaddingBottom"
            :padding-left="contentPaddingLeft"
            :padding-right="contentPaddingRight"
            :padding-top="contentPaddingTop"
          >
            <slot name="content"></slot>

            <template v-if="$slots['content-overlay']" #overlay>
              <slot name="content-overlay"></slot>
            </template>
          </LayoutContent>

          <LayoutFooter
            v-if="showFooter && !footerFixed"
            :fixed="false"
            :height="footerHeight"
          >
            <slot name="footer"></slot>
          </LayoutFooter>
        </div>

        <LayoutFooter
          v-if="showFooter && footerFixed"
          :fixed="true"
          :height="footerHeight"
        >
          <slot name="footer"></slot>
        </LayoutFooter>
      </SidebarInset>
    </div>

    <slot name="extra"></slot>
  </SidebarProvider>
</template>

<style scoped>
.operon-layout-scroll {
  scrollbar-gutter: stable;
  scrollbar-color: hsl(var(--border)) transparent;
  scrollbar-width: thin;
}
</style>

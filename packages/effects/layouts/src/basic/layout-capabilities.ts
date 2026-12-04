import type { ComputedRef, InjectionKey, MaybeRefOrGetter } from 'vue';

import type { Preferences } from '@operon/preferences';

import { computed, inject, provide, toValue } from 'vue';

import { preferences, updatePreferences } from '@operon/preferences';

export interface LayoutCapabilities {
  canToggleSidebar: boolean;
  hasBreadcrumb: boolean;
  hasHeader: boolean;
  hasSidebar: boolean;
  hasTopMenu: boolean;
  insetFramed: boolean;
  isFullContent: boolean;
  isMobile: boolean;
  isSidebarCollapsed: boolean;
  isSidebarRendered: boolean;
}

export const DEFAULT_LAYOUT_CAPABILITIES: LayoutCapabilities = {
  canToggleSidebar: true,
  hasBreadcrumb: true,
  hasHeader: true,
  hasSidebar: true,
  hasTopMenu: false,
  insetFramed: true,
  isFullContent: false,
  isMobile: false,
  isSidebarCollapsed: false,
  isSidebarRendered: true,
};

const SIDE_LAYOUT_MODES = new Set([
  'header-sidebar-nav',
  'mixed-nav',
  'sidebar-nav',
]);

/**
 * Derive pure O(1) Context Keys from Preferences and sidebar slot availability.
 * Eliminates layout-mode `if/else` checks across chrome widgets.
 */
export function resolveLayoutCapabilities(
  prefs: Preferences = preferences,
  sidebarSlotVisible = true,
): LayoutCapabilities {
  const isMobile = Boolean(prefs.app.isMobile);
  const layoutMode = isMobile ? 'sidebar-nav' : prefs.app.layout;
  const isFullContent = !isMobile && layoutMode === 'full-content';
  const isSideMode = isMobile || SIDE_LAYOUT_MODES.has(layoutMode);

  const hasSidebar =
    !isFullContent &&
    (isMobile || (isSideMode && prefs.sidebar.enable && sidebarSlotVisible));

  const isSidebarRendered = !isMobile && hasSidebar && !prefs.sidebar.hidden;

  const canToggleSidebar =
    !isFullContent &&
    (isMobile || (isSideMode && prefs.sidebar.enable && sidebarSlotVisible));

  const hasHeader =
    !isFullContent && prefs.header.enable && !prefs.header.hidden;

  const hasTopMenu =
    !isMobile &&
    !isFullContent &&
    (layoutMode === 'header-nav' || layoutMode === 'mixed-nav');

  const hasBreadcrumb =
    hasHeader &&
    !hasTopMenu &&
    prefs.breadcrumb.enable &&
    prefs.widget.breadcrumbButtonPosition !== 'none';

  const insetFramed = !isMobile && !isFullContent && prefs.header.enable;

  return {
    canToggleSidebar,
    hasBreadcrumb,
    hasHeader,
    hasSidebar,
    hasTopMenu,
    insetFramed,
    isFullContent,
    isMobile,
    isSidebarCollapsed: Boolean(prefs.sidebar.collapsed),
    isSidebarRendered,
  };
}

export function useLayoutCapabilities(
  sidebarSlotVisible: MaybeRefOrGetter<boolean> = true,
): ComputedRef<LayoutCapabilities> {
  return computed(() =>
    resolveLayoutCapabilities(preferences, toValue(sidebarSlotVisible)),
  );
}

const LAYOUT_CAPABILITIES_KEY: InjectionKey<ComputedRef<LayoutCapabilities>> =
  Symbol('operon-layout-capabilities');

export function useInjectedLayoutCapabilities(): ComputedRef<LayoutCapabilities> {
  const injected = inject(LAYOUT_CAPABILITIES_KEY, null);
  if (injected) {
    return injected;
  }
  return useLayoutCapabilities();
}

export function provideLayoutCapabilities(
  capabilities: ComputedRef<LayoutCapabilities>,
) {
  provide(LAYOUT_CAPABILITIES_KEY, capabilities);
}

/**
 * Unified command for toggling primary sidebar rail state cleanly.
 * Restores a hidden sidebar before toggling collapse so chrome controls never disappear.
 */
export function togglePrimarySidebar() {
  if (preferences.sidebar.hidden) {
    updatePreferences({
      sidebar: {
        collapsed: false,
        hidden: false,
      },
    });
    return;
  }

  updatePreferences({
    sidebar: {
      collapsed: !preferences.sidebar.collapsed,
    },
  });
}

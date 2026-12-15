import type { Preferences } from '@operon/preferences';

import type { LayoutCapabilities } from './layout-capabilities';

import { preferences } from '@operon/preferences';

import {
  resolveLayoutCapabilities,
  togglePrimarySidebar,
} from './layout-capabilities';

export type WidgetZone = 'left' | 'right' | 'sidebar-header';

export interface WidgetZoneEntry {
  slotName: string;
  zone: null | WidgetZone;
}

interface BuildWidgetConfigOptions {
  capabilities?: LayoutCapabilities;
  fallbackSidebarHeaderToLeft?: boolean;
  isMobile: boolean;
  prefs?: Preferences;
  showPreferencesInHeader: boolean;
}

interface WidgetDefinition {
  mobileSidebarFallbackToLeft?: boolean;
  position: (prefs: Preferences) => string | undefined;
  slotName: string;
  visibleWhen: (
    ctx: LayoutCapabilities,
    prefs: Preferences,
    options: BuildWidgetConfigOptions,
  ) => boolean;
}

const WIDGET_REGISTRY: Record<string, WidgetDefinition> = {
  logo: {
    position: (p) => p.widget.logoButtonPosition,
    slotName: 'logo',
    visibleWhen: (_ctx, p) => Boolean(p.widget.logo),
  },
  sidebarToggle: {
    position: (p) => p.widget.sidebarToggleButtonPosition,
    slotName: 'sidebar-toggle',
    visibleWhen: (ctx, p) =>
      !ctx.isMobile && ctx.canToggleSidebar && Boolean(p.widget.sidebarToggle),
  },
  breadcrumb: {
    position: (p) => p.widget.breadcrumbButtonPosition,
    slotName: 'breadcrumb',
    visibleWhen: (ctx) => ctx.hasBreadcrumb,
  },
  globalSearch: {
    position: (p) => p.widget.globalSearchButtonPosition,
    slotName: 'global-search',
    visibleWhen: (_ctx, p) => Boolean(p.widget.globalSearch),
  },
  preferences: {
    position: (p) =>
      (p.app.preferencesButtonPosition as string) === 'header-left'
        ? 'header-left'
        : 'header-right',
    slotName: 'preferences',
    visibleWhen: (ctx, _p, opts) =>
      !ctx.isMobile && opts.showPreferencesInHeader,
  },
  themeToggle: {
    position: (p) => p.widget.themeToggleButtonPosition,
    slotName: 'theme-toggle',
    visibleWhen: (ctx, p) => !ctx.isMobile && Boolean(p.widget.themeToggle),
  },
  languageToggle: {
    position: (p) => p.widget.languageToggleButtonPosition,
    slotName: 'language-toggle',
    visibleWhen: (ctx, p) => !ctx.isMobile && Boolean(p.widget.languageToggle),
  },
  timezone: {
    position: (p) => p.widget.timezoneButtonPosition,
    slotName: 'timezone',
    visibleWhen: (ctx, p) => !ctx.isMobile && Boolean(p.widget.timezone),
  },
  fullscreen: {
    position: (p) => p.widget.fullscreenButtonPosition,
    slotName: 'fullscreen',
    visibleWhen: (ctx, p) => !ctx.isMobile && Boolean(p.widget.fullscreen),
  },
  refresh: {
    position: (p) => p.widget.refreshButtonPosition,
    slotName: 'refresh',
    visibleWhen: (_ctx, p) => Boolean(p.widget.refresh),
  },
  notification: {
    position: (p) => p.widget.notificationButtonPosition,
    slotName: 'notification',
    visibleWhen: (_ctx, p) => Boolean(p.widget.notification),
  },
  lockScreenBtn: {
    position: (p) => p.widget.lockScreenButtonPosition,
    slotName: 'lock-screen-btn',
    visibleWhen: (ctx, p) => !ctx.isMobile && Boolean(p.widget.lockScreen),
  },
  logoutBtn: {
    position: (p) => p.widget.logoutButtonPosition,
    slotName: 'logout-btn',
    visibleWhen: (ctx) => !ctx.isMobile,
  },
  userDropdown: {
    position: (p) => p.widget.userDropdownButtonPosition,
    slotName: 'user-dropdown',
    visibleWhen: () => true,
  },
  workspaceSelector: {
    position: (p) => p.widget.workspaceSelectorButtonPosition,
    slotName: 'workspace-selector',
    visibleWhen: () => true,
  },
  gatewayStatus: {
    position: (p) => p.widget.gatewayStatusButtonPosition,
    slotName: 'gateway-status',
    visibleWhen: () => true,
  },
};

/**
 * Normalize a widget position string into a layout zone.
 */
export function resolveWidgetZone(
  pos?: string,
  fallbackSidebarHeaderToLeft = false,
): null | WidgetZone {
  if (pos === 'header-left') return 'left';
  if (pos === 'header' || pos === 'header-right') return 'right';
  if (pos === 'sidebar-header') {
    return fallbackSidebarHeaderToLeft ? 'left' : 'sidebar-header';
  }
  return null;
}

/**
 * Build zone configuration declaratively from LayoutCapabilities and Preferences.
 */
export function buildWidgetConfigMap(
  options: BuildWidgetConfigOptions,
): Record<string, WidgetZoneEntry> {
  const {
    capabilities,
    fallbackSidebarHeaderToLeft = false,
    isMobile,
    prefs = preferences,
  } = options;

  const ctx =
    capabilities ??
    resolveLayoutCapabilities({
      ...prefs,
      app: { ...prefs.app, isMobile },
    });

  const result: Record<string, WidgetZoneEntry> = {};

  for (const [key, def] of Object.entries(WIDGET_REGISTRY)) {
    const visible = def.visibleWhen(ctx, prefs, options);
    const shouldFallbackLeft =
      fallbackSidebarHeaderToLeft ||
      (ctx.isMobile && Boolean(def.mobileSidebarFallbackToLeft));

    result[key] = {
      slotName: def.slotName,
      zone: visible
        ? resolveWidgetZone(def.position(prefs), shouldFallbackLeft)
        : null,
    };
  }

  return result;
}

/**
 * Collect ordered widget slot names assigned to a specific layout zone.
 */
export function buildOrderedZoneSlots(
  order: readonly string[],
  configMap: Record<string, WidgetZoneEntry>,
  targetZone: WidgetZone,
): string[] {
  const list: string[] = [];
  for (const key of order) {
    const entry = configMap[key];
    if (entry?.zone === targetZone) {
      list.push(entry.slotName);
    }
  }
  return list;
}

/**
 * Open global command palette navigation modal.
 */
export function openGlobalSearchCommand() {
  window.dispatchEvent(
    new CustomEvent('open-command-palette', {
      detail: { mode: 'navigation', initialValue: '' },
    }),
  );
}

export { togglePrimarySidebar as toggleSidebarHidden };

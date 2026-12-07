import type { Component, ComputedRef, Ref } from 'vue';

export type SidebarMode = 'expanded' | 'hidden' | 'rail';

export type StatusBarAlignment = 'left' | 'right';

export type StatusBarTone =
  | 'default'
  | 'error'
  | 'info'
  | 'success'
  | 'warning';

export type Disposer = () => void;

export interface WorkbenchContextKeys {
  auxiliaryVisible: boolean;
  canToggleAuxiliary: boolean;
  canToggleSidebar: boolean;
  commandCenterVisible: boolean;
  hasAuxiliary: boolean;
  hasSidebar: boolean;
  inZenMode: boolean;
  isDesktop: boolean;
  isMobile: boolean;
  sidebarCollapsed: boolean;
  sidebarVisible: boolean;
  statusBarVisible: boolean;
  titlebarVisible: boolean;
}

export interface WorkbenchServiceOptions {
  commandCenterVisible?: (() => boolean) | boolean | Ref<boolean>;
  hasAuxiliary?: (() => boolean) | boolean | Ref<boolean>;
  hasSidebar?: (() => boolean) | boolean | Ref<boolean>;
  initialAuxiliaryVisible?: boolean;
  initialAuxiliaryWidth?: number;
  initialSidebarMode?: SidebarMode;
  initialSidebarWidth?: number;
  initialStatusBarVisible?: boolean;
  isDesktop?: (() => boolean) | boolean | Ref<boolean>;
  isMobile?: (() => boolean) | boolean | Ref<boolean>;
  titlebarVisible?: (() => boolean) | boolean | Ref<boolean>;
}

export interface WorkbenchService {
  auxiliaryOpen: Ref<boolean>;
  auxiliaryWidth: Ref<number>;
  contextKeys: ComputedRef<WorkbenchContextKeys>;
  inZenMode: Ref<boolean>;
  mobileAuxiliaryOpen: Ref<boolean>;
  mobileDrawerOpen: Ref<boolean>;
  setAuxiliaryWidth: (width: number) => void;
  setSidebarMode: (mode: SidebarMode) => void;
  setSidebarWidth: (width: number) => void;
  sidebarMode: Ref<SidebarMode>;
  sidebarWidth: Ref<number>;
  statusBarVisible: Ref<boolean>;
  toggleAuxiliary: () => void;
  toggleSidebar: () => void;
  toggleStatusBar: () => void;
  toggleZenMode: () => void;
}

export interface StatusBarItem {
  alignment: StatusBarAlignment;
  ariaLabel?: string;
  badgeCount?: number;
  component?: Component;
  icon?: Component;
  id: string;
  /** Announce text changes to screen readers via a polite live region. */
  live?: boolean;
  onClick?: () => void;
  priority: number;
  spinning?: boolean;
  text?: string;
  tone?: StatusBarTone;
  tooltip?: string;
  when?: (ctx: WorkbenchContextKeys) => boolean;
}

export interface GhostSashStartOptions {
  collapseThreshold?: number;
  initialWidth: number;
  maxWidth: number;
  minWidth: number;
  onCommit: (width: number) => void;
  onSnapClose?: () => void;
  side?: 'left' | 'right';
}

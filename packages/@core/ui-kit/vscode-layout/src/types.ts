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
  canToggleSidebar: boolean;
  commandCenterVisible: boolean;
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
  hasSidebar?: (() => boolean) | boolean | Ref<boolean>;
  initialSidebarMode?: SidebarMode;
  initialSidebarWidth?: number;
  initialStatusBarVisible?: boolean;
  isDesktop?: (() => boolean) | boolean | Ref<boolean>;
  isMobile?: (() => boolean) | boolean | Ref<boolean>;
  titlebarVisible?: (() => boolean) | boolean | Ref<boolean>;
}

export interface WorkbenchService {
  contextKeys: ComputedRef<WorkbenchContextKeys>;
  inZenMode: Ref<boolean>;
  mobileDrawerOpen: Ref<boolean>;
  setSidebarMode: (mode: SidebarMode) => void;
  setSidebarWidth: (width: number) => void;
  sidebarMode: Ref<SidebarMode>;
  sidebarWidth: Ref<number>;
  statusBarVisible: Ref<boolean>;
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
}

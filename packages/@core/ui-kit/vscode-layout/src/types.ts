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

export type PanelTabId =
  | 'output'
  | 'services'
  | 'tasks'
  | 'terminal'
  | (string & {});

export interface WorkbenchContextKeys {
  auxiliaryVisible: boolean;
  canToggleAuxiliary: boolean;
  canTogglePanel: boolean;
  canToggleSidebar: boolean;
  commandCenterVisible: boolean;
  hasAuxiliary: boolean;
  hasPanel: boolean;
  hasSidebar: boolean;
  inZenMode: boolean;
  isDesktop: boolean;
  isMobile: boolean;
  panelMaximized: boolean;
  panelVisible: boolean;
  sidebarCollapsed: boolean;
  sidebarVisible: boolean;
  statusBarVisible: boolean;
  titlebarVisible: boolean;
}

export interface WorkbenchServiceOptions {
  commandCenterVisible?: (() => boolean) | boolean | Ref<boolean>;
  hasAuxiliary?: (() => boolean) | boolean | Ref<boolean>;
  hasPanel?: (() => boolean) | boolean | Ref<boolean>;
  hasSidebar?: (() => boolean) | boolean | Ref<boolean>;
  initialActivePanelTab?: PanelTabId;
  initialAuxiliaryVisible?: boolean;
  initialAuxiliaryWidth?: number;
  initialPanelHeight?: number;
  initialPanelVisible?: boolean;
  initialSidebarMode?: SidebarMode;
  initialSidebarWidth?: number;
  initialStatusBarVisible?: boolean;
  isDesktop?: (() => boolean) | boolean | Ref<boolean>;
  isMobile?: (() => boolean) | boolean | Ref<boolean>;
  titlebarVisible?: (() => boolean) | boolean | Ref<boolean>;
}

export interface WorkbenchService {
  activePanelTab: Ref<PanelTabId>;
  auxiliaryOpen: Ref<boolean>;
  auxiliaryWidth: Ref<number>;
  contextKeys: ComputedRef<WorkbenchContextKeys>;
  inZenMode: Ref<boolean>;
  mobileAuxiliaryOpen: Ref<boolean>;
  mobileDrawerOpen: Ref<boolean>;
  mobilePanelOpen: Ref<boolean>;
  openPanel: (tabId?: PanelTabId) => void;
  panelHeight: Ref<number>;
  panelMaximized: Ref<boolean>;
  panelOpen: Ref<boolean>;
  setActivePanelTab: (tabId: PanelTabId) => void;
  setAuxiliaryWidth: (width: number) => void;
  setPanelHeight: (height: number) => void;
  setSidebarMode: (mode: SidebarMode) => void;
  setSidebarWidth: (width: number) => void;
  sidebarMode: Ref<SidebarMode>;
  sidebarWidth: Ref<number>;
  statusBarVisible: Ref<boolean>;
  toggleAuxiliary: () => void;
  togglePanel: () => void;
  togglePanelMaximize: () => void;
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
  axis?: 'horizontal' | 'vertical';
  collapseThreshold?: number;
  initialSize?: number;
  initialWidth?: number;
  maxSize?: number;
  maxWidth?: number;
  minSize?: number;
  minWidth?: number;
  onCommit: (size: number) => void;
  onSnapClose?: () => void;
  side?: 'bottom' | 'left' | 'right';
}

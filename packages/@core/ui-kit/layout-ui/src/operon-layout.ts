import type {
  ContentCompactType,
  LayoutHeaderModeType,
  LayoutType,
  ThemeModeType,
} from '@operon-core/typings';

interface OperonLayoutProps {
  /**
   * Main content area width mode
   * wide: Fluid full width
   * compact: Centered fixed max width
   * @default 'wide'
   */
  contentCompact?: ContentCompactType;
  /**
   * Centered compact content width in pixels
   * @default 1200
   */
  contentCompactWidth?: number;
  /**
   * Inner content padding in pixels
   * @default 0
   */
  contentPadding?: number;
  /**
   * Bottom content padding in pixels
   * @default 0
   */
  contentPaddingBottom?: number;
  /**
   * Left content padding in pixels
   * @default 0
   */
  contentPaddingLeft?: number;
  /**
   * Right content padding in pixels
   * @default 0
   */
  contentPaddingRight?: number;
  /**
   * Top content padding in pixels
   * @default 0
   */
  contentPaddingTop?: number;
  /**
   * Show footer
   * @default false
   */
  footerEnable?: boolean;
  /**
   * Pin footer below scroll area
   * @default true
   */
  footerFixed?: boolean;
  /**
   * Footer height in pixels
   * @default 32
   */
  footerHeight?: number;
  /**
   * Header height in pixels
   * @default 48
   */
  headerHeight?: number;
  /**
   * Hide header
   * @default false
   */
  headerHidden?: boolean;
  /**
   * Header positioning mode
   * fixed: Pinned above the scroll container
   * static: Scrolls with main content
   * @default 'fixed'
   */
  headerMode?: LayoutHeaderModeType;
  /**
   * Header theme
   * @default 'light'
   */
  headerTheme?: ThemeModeType;
  /**
   * Show toggle sidebar button inside header
   * @default true
   */
  headerToggleSidebarButton?: boolean;
  /**
   * Render header
   * @default true
   */
  headerVisible?: boolean;
  /**
   * Mobile viewport flag
   * @default false
   */
  isMobile?: boolean;
  /**
   * Active layout mode
   * @default 'sidebar-nav'
   */
  layout?: LayoutType;
  /**
   * Sidebar collapse state (desktop)
   * @default false
   */
  sidebarCollapse?: boolean;
  /**
   * Show menu titles below icons when collapsed
   * @default false
   */
  sidebarCollapseShowTitle?: boolean;
  /**
   * Show bottom collapse toggle button
   * @default true
   */
  sidebarCollapsedButton?: boolean;
  /**
   * Allow drag resizing the desktop sidebar width
   * @default true
   */
  sidebarDraggable?: boolean;
  /**
   * Enable sidebar rail
   * @default true
   */
  sidebarEnable?: boolean;
  /**
   * Pin sidebar open (true = pinned, false = expand on hover)
   * @default false
   */
  sidebarExpandOnHover?: boolean;
  /**
   * Hover-expanded state when unpinned
   * @default false
   */
  sidebarExpandOnHovering?: boolean;
  /**
   * Collapsed rail width when collapse-show-title is enabled
   * @default 80
   */
  sidebarExtraCollapsedWidth?: number;
  /**
   * Show bottom pin/unpin button
   * @default true
   */
  sidebarFixedButton?: boolean;
  /**
   * Hide sidebar completely (preserving space)
   * @default false
   */
  sidebarHidden?: boolean;
  /**
   * Sidebar theme
   * @default 'dark'
   */
  sidebarTheme?: ThemeModeType;
  /**
   * Expanded sidebar width in pixels
   * @default 210
   */
  sidebarWidth?: number;
  /**
   * Collapsed sidebar icon rail width in pixels
   * @default 60
   */
  sideCollapseWidth?: number;
  /**
   * Show tabbar
   * @default true
   */
  tabbarEnable?: boolean;
  /**
   * Tabbar height in pixels
   * @default 38
   */
  tabbarHeight?: number;
  /**
   * Base overlay z-index for popups/drawers
   * @default 20
   */
  zIndex?: number;
}

export type { OperonLayoutProps };

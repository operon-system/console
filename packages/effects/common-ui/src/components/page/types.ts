export interface PageProps {
  /**
   * Auto-adapt height based on visible content height
   */
  autoContentHeight?: boolean;
  contentClass?: string;
  footerClass?: string;
  /**
   * Whether the footer is anchored to the bottom of the page layout.
   * The footer remains in flow so it cannot obscure page content.
   * @default false
   */
  footerFixed?: boolean;
  headerClass?: string;
  /**
   * Custom height offset value (in pixels) to adjust content area sizing
   * when used with autoContentHeight
   * @default 0
   */
  heightOffset?: number;
  /**
   * Show loading state in the page content area.
   * Renders `#loading` slot when provided, or the default spinner overlay otherwise.
   * @default false
   */
  loading?: boolean;
  /**
   * Optional loading caption for the default spinner overlay.
   */
  loadingText?: string;
  /**
   * Minimum delay (ms) before showing the default spinner overlay.
   * @default 50
   */
  minLoadingTime?: number;
  /**
   * Allow the page content area to scroll vertically instead of clamping to full height.
   * @default false
   */
  scrollable?: boolean;
}

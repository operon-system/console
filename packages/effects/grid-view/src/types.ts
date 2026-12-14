import type {
  BrowsersSettings,
  DisplayMonitorInfo,
  TileBrowserWindowsRequest,
  TileBrowserWindowsResponse,
} from '@operon/sdk';

export interface RegionBounds {
  monitorIndex?: number;
  offsetX: number;
  offsetY: number;
  screenHeight: number;
  screenWidth: number;
}

export interface PixelRect {
  height: number;
  width: number;
  x: number;
  y: number;
}

export type RegionPreset = 'bottomRight' | 'full' | 'leftHalf' | 'rightHalf';

export interface GridDraftState {
  columns: number;
  enabled: boolean;
  margin: number;
  mode: 'auto' | 'fixed';
  region: RegionBounds;
  rows: number;
  scaleFactor: number;
}

export interface GridPreviewMetrics {
  cells: number;
  cols: number;
  effectiveSlotW: number;
  rows: number;
  slotH: number;
  slotW: number;
  tooNarrow: boolean;
}

export interface GridNotifyEvent {
  message: string;
  type: 'error' | 'info' | 'success' | 'warning';
}

export interface GridViewClient {
  getMonitors: () => Promise<readonly DisplayMonitorInfo[]>;
  getSettings: () => Promise<BrowsersSettings['grid'] | null>;
  tileWindows: (
    payload: TileBrowserWindowsRequest,
  ) => Promise<TileBrowserWindowsResponse>;
}

export interface GridViewLabels {
  actionFailed: string;
  autoBadge: string;
  autoEnable: string;
  cdpReadyBadge: (cdp: number, total: number) => string;
  columns: string;
  margin: string;
  minWidthWarn: (width: number) => string;
  mixedDpiWarn: string;
  monitorAll: string;
  monitorItem: (num: number) => string;
  monitorPrimary: string;
  monitorsRefresh: string;
  offBadge: string;
  outOfMonitorsWarn: string;
  popoverTitle: string;
  presetCorner: string;
  presetFull: string;
  presetLeft: string;
  presetRight: string;
  previewBtn: string;
  regionResetScreen: string;
  regionSummary: (params: {
    h: number;
    w: number;
    x: number;
    y: number;
  }) => string;
  rows: string;
  saveApplyBtn: string;
  savedMsg: string;
  scaleFactor: string;
  tileEmpty: string;
  tilePartialFail: (params: {
    cols: number;
    failed: number;
    rows: number;
    tiled: number;
  }) => string;
  tileSkippedNoCdp: (count: number) => string;
  tileSuccess: (params: {
    cols: number;
    rows: number;
    tiled: number;
  }) => string;
  triggerLabel: string;
}

export const DEFAULT_GRID_VIEW_LABELS: GridViewLabels = {
  actionFailed: 'Action failed',
  autoBadge: 'Auto',
  autoEnable: 'Auto-grid',
  cdpReadyBadge: (cdp, total) => `${cdp}/${total} CDP`,
  columns: 'Columns',
  margin: 'Gap (px)',
  minWidthWarn: (width) =>
    `Cell width (${width}px) is below desktop Chrome minimum (~500px); lower Zoom if windows touch.`,
  mixedDpiWarn: 'Selection spans monitors with different DPI scaling.',
  monitorAll: 'All monitors',
  monitorItem: (num) => `Monitor ${num}`,
  monitorPrimary: 'Primary',
  monitorsRefresh: 'Rescan',
  offBadge: 'Off',
  outOfMonitorsWarn: 'Region extends outside connected monitors.',
  popoverTitle: 'Window grid matrix',
  presetCorner: 'Bottom-right',
  presetFull: 'Full',
  presetLeft: 'Left half',
  presetRight: 'Right half',
  previewBtn: 'Preview tile',
  regionResetScreen: 'Reset to primary',
  regionSummary: ({ h, w, x, y }) => `Region: ${w}×${h} at (${x}, ${y})`,
  rows: 'Rows',
  saveApplyBtn: 'Save & Tile',
  savedMsg: 'Saved window grid layout',
  scaleFactor: 'Zoom scale',
  tileEmpty: 'No running visible windows to arrange',
  tilePartialFail: ({ cols, failed, rows, tiled }) =>
    `Arranged ${tiled} window(s) into ${cols}×${rows}; ${failed} could not shrink to cell width.`,
  tileSkippedNoCdp: (count) =>
    `${count} running session(s) have no CDP port and stay in launch bounds.`,
  tileSuccess: ({ cols, rows, tiled }) =>
    `Arranged ${tiled} running window(s) into ${cols}×${rows} grid`,
  triggerLabel: 'Grid',
};

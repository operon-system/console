import type { DisplayMonitorInfo } from '@operon/sdk';

import type {
  GridPreviewMetrics,
  PixelRect,
  RegionBounds,
  RegionPreset,
} from './types';

import { clamp, uniq } from 'es-toolkit';

export const MIN_REGION_W = 360;
export const MIN_REGION_H = 260;
export const MICRO_CLICK_PX = 12;
export const SNAP_THRESHOLD_PX = 14;

export function readFallbackScreenMonitor(): DisplayMonitorInfo {
  if (typeof window === 'undefined' || !window.screen) {
    const rect = { height: 1080, width: 1920, x: 0, y: 0 };
    return {
      bounds: rect,
      id: 'DISPLAY1',
      index: 0,
      isPrimary: true,
      name: 'DISPLAY1',
      physicalBounds: rect,
      physicalWorkArea: rect,
      scaleFactor: 1,
      workArea: rect,
    };
  }

  const scr = window.screen as Screen & {
    availLeft?: number;
    availTop?: number;
    left?: number;
    top?: number;
  };
  const availW = Math.max(320, Math.round(scr.availWidth || 1920));
  const availH = Math.max(240, Math.round(scr.availHeight || 1080));
  const availX = Number.isFinite(scr.availLeft)
    ? Math.round(Number(scr.availLeft))
    : 0;
  const availY = Number.isFinite(scr.availTop)
    ? Math.round(Number(scr.availTop))
    : 0;
  const fullW = Math.max(availW, Math.round(scr.width || availW));
  const fullH = Math.max(availH, Math.round(scr.height || availH));
  const outerX = Number.isFinite(scr.left)
    ? Math.round(Number(scr.left))
    : availX;
  const outerY = Number.isFinite(scr.top)
    ? Math.round(Number(scr.top))
    : Math.min(0, availY);
  const scaleFactor = Number.isFinite(window.devicePixelRatio)
    ? Math.max(1, Number(window.devicePixelRatio.toFixed(2)))
    : 1;

  const bounds: PixelRect = {
    height: Math.max(fullH, availY - outerY + availH),
    width: Math.max(fullW, availX - outerX + availW),
    x: Math.min(outerX, availX),
    y: Math.min(outerY, availY),
  };
  const workArea: PixelRect = {
    height: availH,
    width: availW,
    x: availX,
    y: availY,
  };

  return {
    bounds,
    id: 'DISPLAY1',
    index: 0,
    isPrimary: true,
    name: 'DISPLAY1',
    physicalBounds: {
      height: Math.round(bounds.height * scaleFactor),
      width: Math.round(bounds.width * scaleFactor),
      x: Math.round(bounds.x * scaleFactor),
      y: Math.round(bounds.y * scaleFactor),
    },
    physicalWorkArea: {
      height: Math.round(workArea.height * scaleFactor),
      width: Math.round(workArea.width * scaleFactor),
      x: Math.round(workArea.x * scaleFactor),
      y: Math.round(workArea.y * scaleFactor),
    },
    scaleFactor,
    workArea,
  };
}

export function resolveEffectiveMonitors(
  monitors?: null | readonly DisplayMonitorInfo[],
): DisplayMonitorInfo[] {
  return monitors && monitors.length > 0
    ? [...monitors]
    : [readFallbackScreenMonitor()];
}

export function findPrimaryMonitor(
  monitors: readonly DisplayMonitorInfo[],
): DisplayMonitorInfo {
  return (
    monitors.find((m) => m.isPrimary) ??
    monitors[0] ??
    readFallbackScreenMonitor()
  );
}

export function regionToRect(region: RegionBounds): PixelRect {
  return {
    height: Math.max(1, region.screenHeight),
    width: Math.max(1, region.screenWidth),
    x: region.offsetX,
    y: region.offsetY,
  };
}

function intersectionArea(a: PixelRect, b: PixelRect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

export function resolveMonitorForRegion(
  monitors: readonly DisplayMonitorInfo[],
  region: RegionBounds,
): DisplayMonitorInfo {
  const cx = region.offsetX + region.screenWidth / 2;
  const cy = region.offsetY + region.screenHeight / 2;
  const byCenter = monitors.find(
    (m) =>
      cx >= m.bounds.x &&
      cx <= m.bounds.x + m.bounds.width &&
      cy >= m.bounds.y &&
      cy <= m.bounds.y + m.bounds.height,
  );
  if (byCenter) return byCenter;

  const rect = regionToRect(region);
  let best: DisplayMonitorInfo | null = null;
  let bestArea = 0;
  for (const m of monitors) {
    const area = intersectionArea(rect, m.bounds);
    if (area > bestArea) {
      bestArea = area;
      best = m;
    }
  }
  if (best) return best;

  if (region.monitorIndex !== undefined) {
    const byIdx = monitors.find((m) => m.index === region.monitorIndex);
    if (byIdx) return byIdx;
  }
  return findPrimaryMonitor(monitors);
}

export function computeWorldEnvelope(
  monitors: readonly DisplayMonitorInfo[],
  region: RegionBounds,
  includeRegion = true,
): PixelRect {
  const rects = monitors.map((m) => m.bounds);
  if (includeRegion) rects.push(regionToRect(region));
  if (rects.length === 0) return { height: 1080, width: 1920, x: 0, y: 0 };

  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  return {
    height: Math.max(240, maxY - minY),
    width: Math.max(320, maxX - minX),
    x: minX,
    y: minY,
  };
}

export function computeMonitorSnapAxes(
  monitors: readonly DisplayMonitorInfo[],
): { snapX: number[]; snapY: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const m of monitors) {
    const { workArea: wa, bounds: b } = m;
    xs.push(
      wa.x,
      wa.x + Math.floor(wa.width / 2),
      wa.x + wa.width,
      b.x,
      b.x + b.width,
    );
    ys.push(
      wa.y,
      wa.y + Math.floor(wa.height / 2),
      wa.y + wa.height,
      b.y,
      b.y + b.height,
    );
  }
  return { snapX: uniq(xs), snapY: uniq(ys) };
}

export function snapCoordinate(
  val: number,
  candidates: readonly number[],
  threshold = SNAP_THRESHOLD_PX,
): number {
  for (const target of candidates) {
    if (Math.abs(val - target) <= threshold) return target;
  }
  return val;
}

function fitRectInBox(
  rect: PixelRect,
  box: PixelRect,
  mode: 'clip' | 'slide',
  monitors: readonly DisplayMonitorInfo[],
): RegionBounds {
  const minW = Math.min(MIN_REGION_W, Math.max(1, box.width));
  const minH = Math.min(MIN_REGION_H, Math.max(1, box.height));
  let left: number;
  let top: number;
  let width: number;
  let height: number;

  if (mode === 'slide') {
    width = clamp(Math.round(rect.width), minW, box.width);
    height = clamp(Math.round(rect.height), minH, box.height);
    left = clamp(rect.x, box.x, box.x + box.width - width);
    top = clamp(rect.y, box.y, box.y + box.height - height);
  } else {
    left = clamp(rect.x, box.x, box.x + box.width - minW);
    top = clamp(rect.y, box.y, box.y + box.height - minH);
    width = clamp(rect.width, minW, box.x + box.width - left);
    height = clamp(rect.height, minH, box.y + box.height - top);
  }

  const next: RegionBounds = {
    offsetX: Math.round(left),
    offsetY: Math.round(top),
    screenHeight: Math.round(height),
    screenWidth: Math.round(width),
  };
  next.monitorIndex = resolveMonitorForRegion(monitors, next).index;
  return next;
}

export function clampAndNormalizeRegion(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bounds: PixelRect,
  monitors: readonly DisplayMonitorInfo[],
): RegionBounds {
  return fitRectInBox(
    {
      height: Math.abs(y2 - y1),
      width: Math.abs(x2 - x1),
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
    },
    bounds,
    'clip',
    monitors,
  );
}

function resolveSpanningWorkBand(
  touched: readonly DisplayMonitorInfo[],
): null | PixelRect {
  const minX = Math.min(...touched.map((m) => m.workArea.x));
  const maxRight = Math.max(
    ...touched.map((m) => m.workArea.x + m.workArea.width),
  );
  const sharedTop = Math.max(...touched.map((m) => m.workArea.y));
  const sharedBottom = Math.min(
    ...touched.map((m) => m.workArea.y + m.workArea.height),
  );
  if (sharedBottom > sharedTop && maxRight > minX) {
    return {
      height: sharedBottom - sharedTop,
      width: maxRight - minX,
      x: minX,
      y: sharedTop,
    };
  }
  return null;
}

export function clampRegionToMonitors(
  region: RegionBounds,
  monitors: readonly DisplayMonitorInfo[],
): RegionBounds {
  if (monitors.length === 0) return region;
  const rect = regionToRect(region);
  const touched = monitors.filter((m) => intersectionArea(rect, m.bounds) > 0);
  const single = touched[0];
  if (touched.length === 1 && single) {
    return fitRectInBox(rect, single.workArea, 'slide', monitors);
  }
  if (touched.length > 1) {
    const band = resolveSpanningWorkBand(touched);
    if (band) return fitRectInBox(rect, band, 'slide', monitors);
  }
  const fallback = resolveMonitorForRegion(monitors, region);
  return fitRectInBox(rect, fallback.workArea, 'slide', monitors);
}

export function presetForMonitorWorkArea(
  monitor: DisplayMonitorInfo,
  preset: RegionPreset,
): RegionBounds {
  const wa = monitor.workArea;
  const halfW = Math.floor(wa.width / 2);
  const halfH = Math.floor(wa.height / 2);

  switch (preset) {
    case 'bottomRight': {
      return {
        monitorIndex: monitor.index,
        offsetX: wa.x + halfW,
        offsetY: wa.y + halfH,
        screenHeight: Math.max(MIN_REGION_H, wa.height - halfH),
        screenWidth: Math.max(MIN_REGION_W, wa.width - halfW),
      };
    }
    case 'leftHalf': {
      return {
        monitorIndex: monitor.index,
        offsetX: wa.x,
        offsetY: wa.y,
        screenHeight: wa.height,
        screenWidth: Math.max(MIN_REGION_W, halfW),
      };
    }
    case 'rightHalf': {
      return {
        monitorIndex: monitor.index,
        offsetX: wa.x + halfW,
        offsetY: wa.y,
        screenHeight: wa.height,
        screenWidth: Math.max(MIN_REGION_W, wa.width - halfW),
      };
    }
    default: {
      return {
        monitorIndex: monitor.index,
        offsetX: wa.x,
        offsetY: wa.y,
        screenHeight: wa.height,
        screenWidth: wa.width,
      };
    }
  }
}

/** Computes a usable workArea spanning all connected monitors (aligned to shared vertical band). */
export function presetForAllMonitorsWorkArea(
  monitors: readonly DisplayMonitorInfo[],
): RegionBounds {
  const list = resolveEffectiveMonitors(monitors);
  if (list.length === 1 && list[0]) {
    return presetForMonitorWorkArea(list[0], 'full');
  }
  const band = resolveSpanningWorkBand(list);
  const target = band ?? findPrimaryMonitor(list).workArea;
  const next: RegionBounds = {
    offsetX: target.x,
    offsetY: target.y,
    screenHeight: target.height,
    screenWidth: target.width,
  };
  next.monitorIndex = resolveMonitorForRegion(list, next).index;
  return next;
}

export function isRegionOutsideMonitors(
  monitors: readonly DisplayMonitorInfo[],
  region: RegionBounds,
): boolean {
  if (monitors.length === 0) return false;
  const rect = regionToRect(region);
  const coveredArea = monitors.reduce(
    (sum, m) => sum + intersectionArea(rect, m.bounds),
    0,
  );
  return coveredArea < rect.width * rect.height * 0.85;
}

export function doesRegionSpanMixedDpi(
  monitors: readonly DisplayMonitorInfo[],
  region: RegionBounds,
): boolean {
  const rect = regionToRect(region);
  const touched = monitors.filter(
    (m) => intersectionArea(rect, m.bounds) > 100,
  );
  if (touched.length <= 1) return false;
  return uniq(touched.map((m) => m.scaleFactor.toFixed(2))).length > 1;
}

export function toPercentRect(
  rect: PixelRect,
  world: PixelRect,
): { height: string; left: string; top: string; width: string } {
  return {
    height: `${(rect.height / world.height) * 100}%`,
    left: `${((rect.x - world.x) / world.width) * 100}%`,
    top: `${((rect.y - world.y) / world.height) * 100}%`,
    width: `${(rect.width / world.width) * 100}%`,
  };
}

/** Mirrors Rust `GridSettings::calculate_grid_dimensions` breakpoints. */
export function calculateGridDimensions(
  mode: 'auto' | 'fixed',
  columns: number,
  rows: number,
  activeCount: number,
): { cols: number; rows: number } {
  if (mode === 'fixed') {
    return { cols: Math.max(1, columns), rows: Math.max(1, rows) };
  }
  const n = Math.max(1, activeCount);
  if (n === 1) return { cols: 1, rows: 1 };
  if (n === 2) return { cols: 2, rows: 1 };
  if (n <= 4) return { cols: 2, rows: 2 };
  if (n <= 6) return { cols: 3, rows: 2 };
  if (n <= 9) return { cols: 3, rows: 3 };
  const c = Math.max(1, Math.ceil(Math.sqrt(n)));
  return { cols: c, rows: Math.max(1, Math.ceil(n / c)) };
}

function computeCellAxisSize(
  available: number,
  count: number,
  gap: number,
  minAxis: number,
): number {
  const perCell = Math.floor(available / count);
  if (gap === 0 && available >= count * minAxis) {
    return perCell;
  }
  if (available > 0 && available < count * minAxis) {
    return Math.max(1, perCell);
  }
  return Math.max(minAxis, perCell);
}

/** Mirrors Rust `GridSettings::bounds_in_grid` and computes Chromium DIP warning width. */
export function calculateGridPreview(params: {
  activeRunners: number;
  columns: number;
  margin: number;
  mode: 'auto' | 'fixed';
  osScaleFactor: number;
  region: RegionBounds;
  rows: number;
  scaleFactor: number;
}): GridPreviewMetrics {
  const { cols, rows } = calculateGridDimensions(
    params.mode,
    params.columns,
    params.rows,
    params.activeRunners,
  );
  const gap = Math.max(0, params.margin);
  const availW = Math.max(0, params.region.screenWidth - gap * (cols + 1));
  const availH = Math.max(0, params.region.screenHeight - gap * (rows + 1));
  const slotW = computeCellAxisSize(availW, cols, gap, 200);
  const slotH = computeCellAxisSize(availH, rows, gap, 150);

  const effectiveScale =
    Math.abs(params.scaleFactor - 1) > 0.001
      ? params.osScaleFactor / Math.max(0.25, params.scaleFactor)
      : 1;
  const effectiveSlotW = Math.round(slotW * effectiveScale);
  return {
    cells: cols * rows,
    cols,
    effectiveSlotW,
    rows,
    slotH,
    slotW,
    tooNarrow: effectiveSlotW < 500,
  };
}

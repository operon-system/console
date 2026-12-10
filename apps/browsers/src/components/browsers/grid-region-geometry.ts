import type { DisplayMonitorInfo } from '@operon/sdk';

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

export const MIN_REGION_W = 360;
export const MIN_REGION_H = 260;
export const MICRO_CLICK_PX = 12;
export const SNAP_THRESHOLD_PX = 14;

export function readFallbackScreenMonitor(): DisplayMonitorInfo {
  if (typeof window === 'undefined' || !window.screen) {
    const fallbackRect = { height: 1040, width: 1920, x: 0, y: 0 };
    const outerRect = { height: 1080, width: 1920, x: 0, y: 0 };
    return {
      bounds: outerRect,
      id: 'DISPLAY1',
      index: 0,
      isPrimary: true,
      name: 'DISPLAY1',
      physicalBounds: outerRect,
      physicalWorkArea: fallbackRect,
      scaleFactor: 1,
      workArea: fallbackRect,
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
  const scaleFactor = Number.isFinite(window.devicePixelRatio)
    ? Math.max(1, Number(window.devicePixelRatio.toFixed(2)))
    : 1;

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
  if (monitors && monitors.length > 0) {
    return [...monitors];
  }
  return [readFallbackScreenMonitor()];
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

function pointInRect(x: number, y: number, rect: PixelRect, pad = 0): boolean {
  return (
    x >= rect.x - pad &&
    x <= rect.x + rect.width + pad &&
    y >= rect.y - pad &&
    y <= rect.y + rect.height + pad
  );
}

function intersectionArea(a: PixelRect, b: PixelRect): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 <= x1 || y2 <= y1) return 0;
  return (x2 - x1) * (y2 - y1);
}

export function resolveMonitorForRegion(
  monitors: readonly DisplayMonitorInfo[],
  region: RegionBounds,
): DisplayMonitorInfo {
  const cx = region.offsetX + region.screenWidth / 2;
  const cy = region.offsetY + region.screenHeight / 2;

  const byCenter = monitors.find((m) => pointInRect(cx, cy, m.bounds));
  if (byCenter) return byCenter;

  const rRect = regionToRect(region);
  let bestMonitor: DisplayMonitorInfo | null = null;
  let bestOverlap = 0;
  for (const m of monitors) {
    const area = intersectionArea(rRect, m.bounds);
    if (area > bestOverlap) {
      bestOverlap = area;
      bestMonitor = m;
    }
  }
  if (bestMonitor) return bestMonitor;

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
  const rects: PixelRect[] = monitors.map((m) => m.bounds);
  if (includeRegion) {
    rects.push(regionToRect(region));
  }
  if (rects.length === 0) {
    return { height: 1080, width: 1920, x: 0, y: 0 };
  }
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
  const snapX = new Set<number>();
  const snapY = new Set<number>();
  for (const m of monitors) {
    const wa = m.workArea;
    const b = m.bounds;
    snapX.add(wa.x);
    snapX.add(wa.x + Math.floor(wa.width / 2));
    snapX.add(wa.x + wa.width);
    snapX.add(b.x);
    snapX.add(b.x + b.width);

    snapY.add(wa.y);
    snapY.add(wa.y + Math.floor(wa.height / 2));
    snapY.add(wa.y + wa.height);
    snapY.add(b.y);
    snapY.add(b.y + b.height);
  }
  return {
    snapX: [...snapX],
    snapY: [...snapY],
  };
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

function clampRectToBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bounds: PixelRect,
): { offsetX: number; offsetY: number; screenHeight: number; screenWidth: number } {
  const maxX = bounds.x + bounds.width;
  const maxY = bounds.y + bounds.height;
  const minW = Math.min(MIN_REGION_W, Math.max(1, bounds.width));
  const minH = Math.min(MIN_REGION_H, Math.max(1, bounds.height));
  const left = Math.max(bounds.x, Math.min(maxX - minW, Math.min(x1, x2)));
  const top = Math.max(bounds.y, Math.min(maxY - minH, Math.min(y1, y2)));
  const width = Math.max(minW, Math.min(maxX - left, Math.abs(x2 - x1)));
  const height = Math.max(minH, Math.min(maxY - top, Math.abs(y2 - y1)));
  return {
    offsetX: Math.round(left),
    offsetY: Math.round(top),
    screenHeight: Math.round(height),
    screenWidth: Math.round(width),
  };
}

export function clampAndNormalizeRegion(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bounds: PixelRect,
  monitors: readonly DisplayMonitorInfo[],
): RegionBounds {
  const next: RegionBounds = clampRectToBox(x1, y1, x2, y2, bounds);
  next.monitorIndex = resolveMonitorForRegion(monitors, next).index;
  return next;
}

function slideRectIntoBox(
  rect: PixelRect,
  bounds: PixelRect,
  monitors: readonly DisplayMonitorInfo[],
): RegionBounds {
  const minW = Math.min(MIN_REGION_W, Math.max(1, bounds.width));
  const minH = Math.min(MIN_REGION_H, Math.max(1, bounds.height));
  const width = Math.max(minW, Math.min(bounds.width, Math.round(rect.width)));
  const height = Math.max(minH, Math.min(bounds.height, Math.round(rect.height)));
  const maxX = bounds.x + bounds.width - width;
  const maxY = bounds.y + bounds.height - height;
  const next: RegionBounds = {
    offsetX: Math.round(Math.max(bounds.x, Math.min(maxX, rect.x))),
    offsetY: Math.round(Math.max(bounds.y, Math.min(maxY, rect.y))),
    screenHeight: height,
    screenWidth: width,
  };
  next.monitorIndex = resolveMonitorForRegion(monitors, next).index;
  return next;
}

/** Keeps an interactively drawn or moved region inside real monitor workAreas (no top gaps or taskbar drift). */
export function clampRegionToMonitors(
  region: RegionBounds,
  monitors: readonly DisplayMonitorInfo[],
): RegionBounds {
  if (monitors.length === 0) return region;
  const rect = regionToRect(region);
  const touched = monitors.filter((m) => intersectionArea(rect, m.bounds) > 0);

  if (touched.length === 0) {
    const target = resolveMonitorForRegion(monitors, region);
    return slideRectIntoBox(rect, target.workArea, monitors);
  }

  const singleMonitor = touched[0];
  if (touched.length === 1 && singleMonitor) {
    return slideRectIntoBox(rect, singleMonitor.workArea, monitors);
  }

  const minX = Math.min(...touched.map((m) => m.workArea.x));
  const maxRight = Math.max(
    ...touched.map((m) => m.workArea.x + m.workArea.width),
  );
  const sharedTop = Math.max(...touched.map((m) => m.workArea.y));
  const sharedBottom = Math.min(
    ...touched.map((m) => m.workArea.y + m.workArea.height),
  );

  if (sharedBottom > sharedTop && maxRight > minX) {
    return slideRectIntoBox(
      rect,
      {
        height: sharedBottom - sharedTop,
        width: maxRight - minX,
        x: minX,
        y: sharedTop,
      },
      monitors,
    );
  }

  const primary = resolveMonitorForRegion(monitors, region);
  return slideRectIntoBox(rect, primary.workArea, monitors);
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
    case 'full':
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

export function isRegionOutsideMonitors(
  monitors: readonly DisplayMonitorInfo[],
  region: RegionBounds,
): boolean {
  if (monitors.length === 0) return false;
  const rect = regionToRect(region);
  const totalArea = rect.width * rect.height;
  const coveredArea = monitors.reduce(
    (sum, m) => sum + intersectionArea(rect, m.bounds),
    0,
  );
  return coveredArea < totalArea * 0.85;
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
  const scales = new Set(touched.map((m) => m.scaleFactor.toFixed(2)));
  return scales.size > 1;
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

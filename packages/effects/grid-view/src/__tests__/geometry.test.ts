import type { DisplayMonitorInfo } from '@operon/sdk';

import { describe, expect, it } from 'vitest';

import {
  calculateGridPreview,
  clampRegionToMonitors,
  computeWorldEnvelope,
  doesRegionSpanMixedDpi,
  isRegionOutsideMonitors,
  presetForAllMonitorsWorkArea,
  presetForMonitorWorkArea,
  resolveMonitorForRegion,
} from '../geometry';

const MONITORS: DisplayMonitorInfo[] = [
  {
    bounds: { height: 1080, width: 1920, x: 0, y: 0 },
    id: 'DISPLAY1',
    index: 0,
    isPrimary: true,
    name: 'DISPLAY1',
    physicalBounds: { height: 1080, width: 1920, x: 0, y: 0 },
    physicalWorkArea: { height: 1040, width: 1920, x: 0, y: 0 },
    scaleFactor: 1,
    workArea: { height: 1040, width: 1920, x: 0, y: 0 },
  },
  {
    bounds: { height: 1152, width: 2048, x: -2048, y: 0 },
    id: 'DISPLAY2',
    index: 1,
    isPrimary: false,
    name: 'DISPLAY2',
    physicalBounds: { height: 1440, width: 2560, x: -2560, y: 0 },
    physicalWorkArea: { height: 1380, width: 2560, x: -2560, y: 0 },
    scaleFactor: 1.25,
    workArea: { height: 1104, width: 2048, x: -2048, y: 0 },
  },
];

describe('grid-view geometry helpers', () => {
  it('computes desktop world envelope spanning negative-X secondary monitors', () => {
    const world = computeWorldEnvelope(MONITORS, {
      offsetX: 0,
      offsetY: 0,
      screenHeight: 1040,
      screenWidth: 1920,
    });
    expect(world).toEqual({
      height: 1152,
      width: 3968,
      x: -2048,
      y: 0,
    });
  });

  it('generates presets strictly within the selected secondary monitor workArea', () => {
    const secondary = MONITORS[1];
    if (!secondary) throw new Error('Expected secondary monitor fixture');
    const leftHalf = presetForMonitorWorkArea(secondary, 'leftHalf');
    expect(leftHalf).toEqual({
      monitorIndex: 1,
      offsetX: -2048,
      offsetY: 0,
      screenHeight: 1104,
      screenWidth: 1024,
    });
    expect(resolveMonitorForRegion(MONITORS, leftHalf).index).toBe(1);
  });

  it('computes spanning multi-monitor preset aligned to shared vertical workArea band', () => {
    const allFull = presetForAllMonitorsWorkArea(MONITORS);
    expect(allFull).toEqual({
      monitorIndex: 1,
      offsetX: -2048,
      offsetY: 0,
      screenHeight: 1040,
      screenWidth: 3968,
    });
  });

  it('detects unplugged external monitor regions and mixed-DPI spanning regions', () => {
    expect(
      isRegionOutsideMonitors(MONITORS, {
        offsetX: 4000,
        offsetY: 0,
        screenHeight: 900,
        screenWidth: 1200,
      }),
    ).toBe(true);

    expect(
      isRegionOutsideMonitors(MONITORS, {
        offsetX: -500,
        offsetY: 0,
        screenHeight: 900,
        screenWidth: 1200,
      }),
    ).toBe(false);

    expect(
      doesRegionSpanMixedDpi(MONITORS, {
        offsetX: -500,
        offsetY: 0,
        screenHeight: 900,
        screenWidth: 1200,
      }),
    ).toBe(true);

    expect(
      doesRegionSpanMixedDpi(MONITORS, {
        offsetX: -1900,
        offsetY: 0,
        screenHeight: 900,
        screenWidth: 1200,
      }),
    ).toBe(false);
  });

  it('clamps off-screen and L-shaped dead-zone overhangs inside real monitor bounds', () => {
    const lShaped: DisplayMonitorInfo[] = [
      ...MONITORS.slice(0, 1),
      {
        bounds: { height: 720, width: 1280, x: 1920, y: 0 },
        id: 'DISPLAY2',
        index: 1,
        isPrimary: false,
        name: 'DISPLAY2',
        physicalBounds: { height: 720, width: 1280, x: 1920, y: 0 },
        physicalWorkArea: { height: 680, width: 1280, x: 1920, y: 0 },
        scaleFactor: 1,
        workArea: { height: 680, width: 1280, x: 1920, y: 0 },
      },
    ];

    const clampedM2 = clampRegionToMonitors(
      { offsetX: 1920, offsetY: 400, screenHeight: 600, screenWidth: 1280 },
      lShaped,
    );
    expect(clampedM2).toEqual({
      monitorIndex: 1,
      offsetX: 1920,
      offsetY: 80,
      screenHeight: 600,
      screenWidth: 1280,
    });

    const clampedSpan = clampRegionToMonitors(
      { offsetX: 960, offsetY: 0, screenHeight: 1080, screenWidth: 1920 },
      lShaped,
    );
    expect(clampedSpan).toEqual({
      monitorIndex: 0,
      offsetX: 960,
      offsetY: 0,
      screenHeight: 680,
      screenWidth: 1920,
    });

    const pulledBack = clampRegionToMonitors(
      { offsetX: 5000, offsetY: 5000, screenHeight: 600, screenWidth: 800 },
      lShaped,
    );
    expect(pulledBack.offsetX).toBeGreaterThanOrEqual(0);
    expect(pulledBack.offsetX + pulledBack.screenWidth).toBeLessThanOrEqual(
      1920,
    );
    expect(pulledBack.offsetY + pulledBack.screenHeight).toBeLessThanOrEqual(
      1040,
    );

    const snappedTop = clampRegionToMonitors(
      { offsetX: 0, offsetY: 15, screenHeight: 1040, screenWidth: 1920 },
      lShaped,
    );
    expect(snappedTop).toEqual({
      monitorIndex: 0,
      offsetX: 0,
      offsetY: 0,
      screenHeight: 1040,
      screenWidth: 1920,
    });
  });

  it('synchronizes preview cell math and DIP width warning with Rust slot calculation', () => {
    const zeroGap = calculateGridPreview({
      activeRunners: 9,
      columns: 3,
      margin: 0,
      mode: 'fixed',
      osScaleFactor: 1,
      region: { offsetX: 0, offsetY: 0, screenHeight: 1032, screenWidth: 1920 },
      rows: 3,
      scaleFactor: 1,
    });
    expect(zeroGap).toEqual({
      cells: 9,
      cols: 3,
      effectiveSlotW: 640,
      rows: 3,
      slotH: 344,
      slotW: 640,
      tooNarrow: false,
    });

    const zoomed = calculateGridPreview({
      activeRunners: 9,
      columns: 3,
      margin: 0,
      mode: 'fixed',
      osScaleFactor: 1,
      region: { offsetX: 0, offsetY: 0, screenHeight: 1032, screenWidth: 1920 },
      rows: 3,
      scaleFactor: 1.5,
    });
    expect(zoomed.effectiveSlotW).toBe(427);
    expect(zoomed.tooNarrow).toBe(true);
  });
});

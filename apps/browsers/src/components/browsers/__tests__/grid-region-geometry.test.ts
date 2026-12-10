import type { DisplayMonitorInfo } from '@operon/sdk';

import { describe, expect, it } from 'vitest';

import {
  clampRegionToMonitors,
  computeWorldEnvelope,
  doesRegionSpanMixedDpi,
  isRegionOutsideMonitors,
  presetForMonitorWorkArea,
  resolveMonitorForRegion,
} from '../grid-region-geometry';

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

describe('grid-region-geometry multi-monitor helpers', () => {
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
    const leftHalf = presetForMonitorWorkArea(MONITORS[1]!, 'leftHalf');
    expect(leftHalf).toEqual({
      monitorIndex: 1,
      offsetX: -2048,
      offsetY: 0,
      screenHeight: 1104,
      screenWidth: 1024,
    });
    expect(resolveMonitorForRegion(MONITORS, leftHalf).index).toBe(1);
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

    // Region wholly inside shorter Monitor 2 slides up out of dead space below workArea (680)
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

    // Region spanning both monitors clamps vertically to shared 0..680 workArea band
    const clampedSpan = clampRegionToMonitors(
      { offsetX: 960, offsetY: 0, screenHeight: 1080, screenWidth: 1920 },
      lShaped,
    );
    expect(clampedSpan.offsetX).toBe(960);
    expect(clampedSpan.screenWidth).toBe(1920);
    expect(clampedSpan.offsetY).toBe(0);
    expect(clampedSpan.screenHeight).toBe(680);

    // Off-screen region returns onto primary monitor workArea bounds
    const pulledBack = clampRegionToMonitors(
      { offsetX: 5000, offsetY: 5000, screenHeight: 600, screenWidth: 800 },
      lShaped,
    );
    expect(pulledBack.offsetX).toBeGreaterThanOrEqual(0);
    expect(pulledBack.offsetX + pulledBack.screenWidth).toBeLessThanOrEqual(1920);
    expect(pulledBack.offsetY + pulledBack.screenHeight).toBeLessThanOrEqual(1040);
    // Full-height workArea region shifted down +15px snaps back cleanly to offsetY=0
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
});

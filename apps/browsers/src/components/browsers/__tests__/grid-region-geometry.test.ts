import type { DisplayMonitorInfo } from '@operon/sdk';

import { describe, expect, it } from 'vitest';

import {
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
});

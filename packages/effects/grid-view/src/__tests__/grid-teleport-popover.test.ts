// @vitest-environment happy-dom
import type {
  DisplayMonitorInfo,
  TileBrowserWindowsRequest,
  TileBrowserWindowsResponse,
} from '@operon/sdk';

import { createApp, h, nextTick } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GridTeleportPopover from '../GridTeleportPopover.vue';

async function flushUi(rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('gridTeleportPopover package component', () => {
  const monitorsList: DisplayMonitorInfo[] = [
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

  let nextTileResponse: TileBrowserWindowsResponse;

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
    nextTileResponse = {
      columns: 4,
      failed: 0,
      mode: 'fixed',
      rows: 2,
      skippedNoCdp: 0,
      tiled: 3,
    };
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('hydrates settings via Vue Query, steps controls, emits notifications, and posts preview/save tile payloads', async () => {
    const getSettings = vi.fn(async () => ({
      behavior: {
        autoRecycleSlots: true,
        enforceCdpBounds: true,
        scaleFactor: 1,
      },
      display: {
        margin: 8,
        monitorIndex: 0,
        offsetX: 0,
        offsetY: 0,
        screenHeight: 1040,
        screenWidth: 1920,
      },
      enabled: true,
      matrix: { columns: 3, rows: 2 },
      mode: 'auto' as const,
    }));
    const getMonitors = vi.fn(async () => monitorsList);
    const tileWindows = vi.fn(
      async (_req: TileBrowserWindowsRequest) => nextTileResponse,
    );
    const notify = vi.fn();

    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(GridTeleportPopover, {
          client: { getMonitors, getSettings, tileWindows },
          onNotify: notify,
          runningCdpCount: 2,
          runningCount: 3,
        }),
    });
    app.mount(host);
    await flushUi();

    document
      .querySelector<HTMLButtonElement>('[data-testid="grid-teleport-trigger"]')
      ?.click();
    await flushUi();

    expect(
      document.querySelector('[data-testid="grid-teleport-popover"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="grid-cdp-status-badge"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="grid-teleport-nocdp-alert"]'),
    ).not.toBeNull();

    document
      .querySelector<HTMLButtonElement>('[data-testid="grid-preset-2x2"]')
      ?.click();
    await flushUi();
    document
      .querySelector<HTMLButtonElement>('[data-testid="grid-cols-inc"]')
      ?.click();
    await flushUi();
    document
      .querySelector<HTMLButtonElement>('[data-testid="grid-margin-inc"]')
      ?.click();
    await flushUi();
    document
      .querySelector<HTMLButtonElement>('[data-testid="grid-monitor-chip-1"]')
      ?.click();
    await flushUi();

    expect(
      document
        .querySelector('[data-testid="grid-cols-val"]')
        ?.textContent?.trim(),
    ).toBe('3');
    expect(
      document
        .querySelector('[data-testid="grid-margin-val"]')
        ?.textContent?.trim(),
    ).toBe('12');

    nextTileResponse = {
      columns: 3,
      failed: 1,
      mode: 'fixed',
      rows: 2,
      skippedNoCdp: 1,
      tiled: 1,
    };
    document
      .querySelector<HTMLButtonElement>(
        '[data-testid="grid-teleport-preview-btn"]',
      )
      ?.click();
    await flushUi();

    expect(tileWindows).toHaveBeenCalledTimes(1);
    expect(tileWindows.mock.calls[0]?.[0]).toMatchObject({
      columns: 3,
      margin: 12,
      mode: 'fixed',
      monitorIndex: 1,
      persist: false,
      rows: 2,
      workArea: {
        offsetX: -2048,
        offsetY: 0,
        screenHeight: 1104,
        screenWidth: 2048,
      },
    });
    expect(notify).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'warning' }),
    );
    expect(
      document.querySelector('[data-testid="grid-teleport-error-alert"]'),
    ).not.toBeNull();

    nextTileResponse = {
      columns: 3,
      failed: 0,
      mode: 'fixed',
      rows: 2,
      skippedNoCdp: 1,
      tiled: 2,
    };
    document
      .querySelector<HTMLButtonElement>('[data-testid="grid-save-apply-btn"]')
      ?.click();
    await flushUi();

    expect(tileWindows).toHaveBeenCalledTimes(2);
    expect(tileWindows.mock.calls[1]?.[0]).toMatchObject({ persist: true });
    expect(notify).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'success' }),
    );

    app.unmount();
    host.remove();
  });
});

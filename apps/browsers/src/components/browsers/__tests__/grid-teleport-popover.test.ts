// @vitest-environment happy-dom
import { createApp, h, nextTick, reactive } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GridTeleportPopover from '../grid-teleport-popover.vue';

const mockFetch = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { daemonPort: 8765, localDaemonFetch: mockFetch },
      events: { navigate: vi.fn(), notify: vi.fn() },
      workspace: reactive({
        activeId: 'local-default',
        activeName: 'Local Workspace',
        activeSlug: 'local',
        isLoading: false,
        items: [],
      }),
    }),
  };
});

async function flushUi(rounds = 5): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('grid teleport popover visual controls and diagnostics', () => {
  const monitorsList = [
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

  let nextTileResponse = {
    columns: 4,
    failed: 0,
    mode: 'fixed',
    rows: 2,
    skippedNoCdp: 0,
    tiled: 3,
  };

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

    mockFetch.mockImplementation(
      async (endpoint: string, init?: RequestInit) => {
        if (endpoint === '/api/v1/browsers/settings') {
          return {
            engine: {
              extraFlags: [],
              headless: false,
              runtimeVersion: null,
              startUrl: null,
              type: 'chromium',
              userAgent: null,
            },
            grid: {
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
              mode: 'auto',
            },
            lifecycle: {
              autoClearCacheOnStop: true,
              gracefulShutdownTimeoutSecs: 5,
              idleSessionTimeoutSecs: 0,
              launchTimeoutSecs: 30,
            },
            network: {
              bypassList: null,
              proxyFailClosed: true,
              proxyProbeTimeoutSecs: 10,
              webrtcMode: 'proxy_shielded',
            },
            optimization: {
              blockImages: false,
              disableDevShmUsage: true,
              disableGpu: false,
              diskCacheSizeMb: 0,
              muteAudio: true,
            },
            resources: {
              cpuThreads: 0,
              jsHeapLimitMb: 0,
              launchStaggerMs: 500,
              maxConcurrentSessions: 0,
              maxCpuPercent: 90,
              minFreeMemoryMb: 1024,
            },
            workspaceDefaults: {},
          };
        }
        if (endpoint === '/api/v1/system/monitors') {
          return { monitors: monitorsList };
        }
        if (
          endpoint === '/api/v1/browsers/grid/tile' &&
          init?.method === 'POST'
        ) {
          return nextTileResponse;
        }
        return {};
      },
    );
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('adjusts presets, steppers, secondary monitor bounds, and sends preview or save requests', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(GridTeleportPopover, {
          daemonHealthy: true,
          runningCdpCount: 2,
          runningCount: 3,
        }),
    });
    app.mount(host);
    await flushUi();

    const trigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="grid-teleport-trigger"]',
    );
    expect(trigger).not.toBeNull();
    trigger?.click();
    await flushUi();

    expect(
      document.querySelector('[data-testid="grid-teleport-popover"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="grid-teleport-nocdp-alert"]'),
    ).not.toBeNull();

    // Select 2x2 preset, then step columns up to 3, and pick Display 2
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

    // Click Teleport preview (persist: false)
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

    const tileCalls = mockFetch.mock.calls.filter(
      ([ep, init]) =>
        ep === '/api/v1/browsers/grid/tile' && init?.method === 'POST',
    );
    expect(tileCalls).toHaveLength(1);
    const previewBody = JSON.parse(String(tileCalls[0]?.[1]?.body));
    expect(previewBody).toMatchObject({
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
    expect(
      document.querySelector('[data-testid="grid-teleport-error-alert"]'),
    ).not.toBeNull();

    // Click Save & Teleport (persist: true)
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

    const saveCalls = mockFetch.mock.calls.filter(
      ([ep, init]) =>
        ep === '/api/v1/browsers/grid/tile' && init?.method === 'POST',
    );
    expect(saveCalls).toHaveLength(2);
    const saveBody = JSON.parse(String(saveCalls[1]?.[1]?.body));
    expect(saveBody.persist).toBe(true);

    app.unmount();
    host.remove();
  });
});

// @vitest-environment happy-dom
import { createApp, h, nextTick, reactive, ref } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import BrowserSettingsSheet from '../browser-settings-sheet.vue';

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

async function flushUi(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

describe('browserSettingsSheet', () => {
  const sampleSettings = {
    engine: {
      extraFlags: ['--disable-notifications'],
      headless: true,
      runtimeVersion: null,
      startUrl: null,
      type: 'chromium',
      userAgent: 'CustomUA/1.0',
    },
    grid: {
      behavior: {
        autoRecycleSlots: true,
        enforceCdpBounds: false,
        scaleFactor: 1.25,
      },
      display: {
        margin: 12,
        monitorIndex: 1,
        offsetX: 10,
        offsetY: 20,
        screenHeight: 1440,
        screenWidth: 2560,
      },
      enabled: true,
      matrix: {
        columns: 4,
        rows: 3,
      },
      mode: 'fixed',
    },
    lifecycle: {
      autoClearCacheOnStop: true,
      gracefulShutdownTimeoutSecs: 5,
      idleSessionTimeoutSecs: 0,
      launchTimeoutSecs: 30,
    },
    network: {
      bypassList: 'localhost;127.0.0.1',
      proxyFailClosed: true,
      proxyProbeTimeoutSecs: 10,
      webrtcMode: 'proxy_shielded',
    },
    optimization: {
      blockImages: false,
      disableDevShmUsage: true,
      disableGpu: false,
      diskCacheSizeMb: 64,
      muteAudio: true,
    },
    resources: {
      cpuThreads: 4,
      jsHeapLimitMb: 512,
      launchStaggerMs: 500,
      maxConcurrentSessions: 6,
      maxCpuPercent: 90,
      minFreeMemoryMb: 1024,
    },
    workspaceDefaults: { 'local-default': 'prf_main' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockImplementation(
      async (endpoint: string, init?: RequestInit) => {
        if (
          endpoint === '/api/v1/browsers/settings' &&
          (!init?.method || init.method === 'GET')
        ) {
          return sampleSettings;
        }
        if (endpoint === '/api/v1/system/info') {
          return {
            dataDir: 'C:/Users/demo/.operon',
            machine: {
              cpuArch: 'x86_64',
              cpuCores: 4,
              cpuThreads: 8,
              hostname: 'workstation',
              os: 'windows',
              osVersion: '11',
              totalMemory: 16 * 1024 * 1024 * 1024,
            },
          };
        }
        if (endpoint === '/api/v1/browsers/drivers') {
          return {
            activeVersion: '148.0',
            releases: [
              {
                channel: 'lts',
                installed: true,
                isActive: true,
                notes: '',
                status: 'recommended',
                tag: 'v148.0-stealth',
                version: '148.0',
              },
            ],
          };
        }
        if (
          endpoint === '/api/v1/browsers/settings' &&
          init?.method === 'PUT'
        ) {
          return JSON.parse(String(init.body));
        }
        return {};
      },
    );
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('locks engine.type + binary path readonly, warns on thread excess, and submits full payload', async () => {
    const open = ref(true);
    const savedSpy = vi.fn();

    const host = document.createElement('div');
    document.body.append(host);

    const errors: unknown[] = [];
    const app = createApp({
      render() {
        return h(BrowserSettingsSheet, {
          'onUpdate:open': (val: boolean) => {
            open.value = val;
          },
          onSaved: savedSpy,
          open: open.value,
        });
      },
    });
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);
    await flushUi();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/browsers/settings',
      expect.objectContaining({ method: 'GET' }),
    );

    const sheetEl = document.querySelector(
      '[data-testid="browser-settings-sheet"]',
    );
    expect(sheetEl?.textContent).not.toContain('Driver v148.0');
    expect(
      document.querySelector('[data-testid="browser-settings-host-capacity"]'),
    ).toBeNull();
    expect(document.querySelector('#bs-monitor-index')).toBeNull();

    // Accordion opens only "before-limits" initially; secondary groups start collapsed
    const limitsToggle = document.querySelector<HTMLButtonElement>(
      '[data-testid="schema-section-toggle-before-limits"]',
    );
    const gridToggle = document.querySelector<HTMLButtonElement>(
      '[data-testid="schema-section-toggle-before-grid"]',
    );
    const networkToggle = document.querySelector<HTMLButtonElement>(
      '[data-testid="schema-section-toggle-before-network-perf"]',
    );
    expect(limitsToggle?.getAttribute('aria-expanded')).toBe('true');
    expect(gridToggle?.getAttribute('aria-expanded')).toBe('false');
    expect(networkToggle?.getAttribute('aria-expanded')).toBe('false');

    const startUrlInput = document.querySelector(
      '[data-testid="browser-settings-start-url"]',
    ) as HTMLInputElement;
    expect(startUrlInput).not.toBeNull();
    startUrlInput.value = 'google.com';
    startUrlInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushUi();

    const tabLabels = [...document.querySelectorAll('[role="tab"]')].map((el) =>
      el.textContent?.trim(),
    );
    expect(tabLabels.some((t) => t?.toLowerCase().includes('before'))).toBe(
      true,
    );
    expect(tabLabels.some((t) => t?.toLowerCase().includes('after'))).toBe(
      true,
    );
    expect(
      document.querySelector('[data-testid="browser-settings-engine-type"]'),
    ).toBeNull();
    expect(
      document.querySelector('[data-testid="browser-settings-binary-path"]'),
    ).toBeNull();

    // Switch accordion to Grid group (collapsing Limits)
    gridToggle?.click();
    await flushUi();
    expect(limitsToggle?.getAttribute('aria-expanded')).toBe('false');
    expect(gridToggle?.getAttribute('aria-expanded')).toBe('true');
    expect(
      document.querySelector('[data-testid="browser-settings-grid-mode"]'),
    ).not.toBeNull();

    const colsInput = document.querySelector(
      '[data-testid="browser-settings-columns"]',
    ) as HTMLInputElement;
    colsInput.value = '5';
    colsInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushUi();

    const detectBtn = document.querySelector(
      '[data-testid="browser-settings-detect-screen"]',
    ) as HTMLButtonElement | null;
    expect(detectBtn).not.toBeNull();
    detectBtn?.click();
    await flushUi();

    // Switch accordion to Network & Performance group (collapsing Grid)
    networkToggle?.click();
    await flushUi();
    expect(gridToggle?.getAttribute('aria-expanded')).toBe('false');
    expect(networkToggle?.getAttribute('aria-expanded')).toBe('true');

    const cpuInput = document.querySelector(
      '[data-testid="browser-settings-cpu-threads"]',
    ) as HTMLInputElement;
    expect(cpuInput.value).toBe('4');
    cpuInput.value = '16';
    cpuInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushUi();

    expect(
      document.querySelector(
        '[data-testid="browser-settings-cpu-threads-warn"]',
      ),
    ).not.toBeNull();

    const uaInput = document.querySelector(
      '#bs-user-agent',
    ) as HTMLInputElement;
    uaInput.value = '';
    uaInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushUi();

    const form = document.querySelector(
      '#browser-settings-form',
    ) as HTMLFormElement;
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await flushUi();

    const putCall = mockFetch.mock.calls.find(
      (call) =>
        call[0] === '/api/v1/browsers/settings' && call[1]?.method === 'PUT',
    );
    expect(putCall).toBeDefined();
    const sent = JSON.parse(String(putCall?.[1]?.body));
    expect(errors).toEqual([]);
    expect(sent.engine.type).toBe('chromium');
    expect(sent.engine.startUrl).toBe('google.com');
    expect(sent.engine.userAgent).toBeNull();
    expect(sent.resources.cpuThreads).toBe(16);
    expect(sent.grid.mode).toBe('fixed');
    expect(sent.grid.matrix.columns).toBe(5);
    expect(sent.grid.display.screenWidth).toBe(
      Math.max(320, Math.round(window.screen.availWidth || 1920)),
    );
    expect(sent.grid.display.screenHeight).toBe(
      Math.max(240, Math.round(window.screen.availHeight || 1080)),
    );
    expect(sent.workspaceDefaults).toEqual({ 'local-default': 'prf_main' });
    expect(savedSpy).toHaveBeenCalledTimes(1);
    expect(open.value).toBe(false);

    app.unmount();
  });
});

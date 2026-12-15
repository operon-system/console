import type { BrowserProfileRecord } from '../../../api/browsers';

import { createApp, h, nextTick, reactive } from 'vue';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetFallbackQueryClient } from '../../../stores/query-client';
import BrowserFormSheet from '../browser-form-sheet.vue';

const mockFetch = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      events: { navigate: vi.fn(), notify: vi.fn() },
      workspace: reactive({
        activeId: 'local-default',
        activeName: 'Local Workspace',
        activeSlug: 'local',
        isLoading: false,
        items: [
          { id: 'local-default', name: 'Local Workspace', slug: 'local' },
        ],
      }),
    }),
  };
});

describe('browserFormSheet proxy sync', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetFallbackQueryClient();
    vi.clearAllMocks();
    mockFetch.mockImplementation(async (path: string) => {
      if (path.includes('/presets')) return [];
      if (path.includes('/drivers')) {
        return { activeVersion: '148.0.7778.215', releases: [], schemas: {} };
      }
      if (path.includes('/proxies')) {
        return [
          {
            displayUri: 'socks5://10.0.0.1:1080',
            host: '10.0.0.1',
            id: 'px_pool_1',
            name: 'Pool SG',
            protocol: 'socks5',
            status: 'alive',
          },
        ];
      }
      return {
        browser: {
          fingerprintConfig: {},
          id: 'prf_1',
          name: 'Updated',
          tags: [],
          workspaceId: 'local-default',
        },
        id: 'prf_1',
        name: 'Updated',
        tags: [],
        workspaceId: 'local-default',
      };
    });
  });

  it('submits custom proxy with null proxyId when __custom__ is active, and typing clears pool proxyId', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const app = createApp({
      render: () =>
        h(BrowserFormSheet, {
          open: true,
          target: {
            createdAt: '2026-01-01T00:00:00Z',
            extensions: [],
            fingerprintConfig: {},
            groupName: 'default',
            id: 'prf_1',
            isDefault: false,
            isRunning: false,
            name: 'Custom Profile',
            proxy: '',
            proxyId: 'px_pool_1',
            startupFlags: [],
            startupUrls: [],
            tags: [],
            timezone: 'UTC',
            updatedAt: '2026-01-01T00:00:00Z',
            userAgent: null,
            workspaceId: 'local-default',
          },
        }),
    });

    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);
    await nextTick();

    // Open Network & Locale accordion section to access proxy combobox
    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-network"]',
      )
      ?.click();
    await nextTick();

    // Wait for proxies fetch to mount pool combobox
    await vi.waitFor(() => {
      const proxyInput =
        document.body.querySelector<HTMLInputElement>('#browser-proxy');
      expect(proxyInput).not.toBeNull();
    });

    // Typing a custom URI switches away from pool proxyId to __custom__
    const proxyInput =
      document.body.querySelector<HTMLInputElement>('#browser-proxy');
    if (!proxyInput) {
      throw new Error('Expected #browser-proxy input');
    }
    proxyInput.value = 'http://custom:8080';
    proxyInput.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();

    const submitBtn = document.body.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );
    expect(submitBtn).not.toBeNull();
    submitBtn?.click();

    await vi.waitFor(() => {
      const patchCall = mockFetch.mock.calls.find(
        ([path, opts]) =>
          String(path).includes('/api/v1/browsers/prf_1') &&
          opts?.method === 'PATCH',
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall?.[1]?.body);
      expect(body.proxy).toBe('http://custom:8080');
      expect(body.proxyId).toBeNull();
    });

    app.unmount();
    host.remove();
  });

  it('drops stale custom proxy when editing a pool-proxied profile', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const app = createApp({
      render: () =>
        h(BrowserFormSheet, {
          open: true,
          target: {
            createdAt: '2026-01-01T00:00:00Z',
            extensions: [],
            fingerprintConfig: {},
            groupName: 'default',
            id: 'prf_pool',
            isDefault: false,
            isRunning: false,
            name: 'Pool Profile',
            proxy: 'http://stale-custom:9999',
            proxyId: 'px_pool_1',
            startupFlags: [],
            startupUrls: [],
            tags: [],
            timezone: 'UTC',
            updatedAt: '2026-01-01T00:00:00Z',
            userAgent: null,
            workspaceId: 'local-default',
          },
        }),
    });

    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);
    await nextTick();

    const submitBtn = document.body.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );
    expect(submitBtn).not.toBeNull();
    submitBtn?.click();

    await vi.waitFor(() => {
      const patchCall = mockFetch.mock.calls.find(
        ([path, opts]) =>
          String(path).includes('/api/v1/browsers/prf_pool') &&
          opts?.method === 'PATCH',
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall?.[1]?.body);
      expect(body.proxy).toBeNull();
      expect(body.proxyId).toBe('px_pool_1');
    });

    app.unmount();
    host.remove();
  });
});

function mountFormSheet(target: BrowserProfileRecord | null) {
  const host = document.createElement('div');
  document.body.append(host);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const app = createApp({
    render: () =>
      h(BrowserFormSheet, {
        open: true,
        target,
      }),
  });
  app.use(createPinia());
  app.use(VueQueryPlugin, { queryClient });
  app.mount(host);
  return () => {
    app.unmount();
    host.remove();
  };
}

function setInputValue(selector: string, value: string) {
  const input = document.body.querySelector<HTMLInputElement>(selector);
  expect(input).not.toBeNull();
  if (!input) {
    throw new Error(`Expected ${selector}`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('browserFormSheet create auto/custom & lossless edit', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetFallbackQueryClient();
    vi.clearAllMocks();
    mockFetch.mockImplementation(async (path: string) => {
      if (path.includes('/presets')) return [];
      if (path.includes('/drivers')) {
        return {
          activeVersion: '148.0.7778.215',
          releases: [
            {
              channel: 'lts',
              installed: true,
              isActive: true,
              notes: '',
              status: 'recommended',
              tag: '148.0.7778.215',
              version: '148.0.7778.215',
            },
            {
              channel: 'archive',
              installed: false,
              isActive: false,
              notes: '',
              status: 'deprecated',
              tag: '142.0.7444.175',
              version: '142.0.7444.175',
            },
          ],
          schemas: {
            '142.0.7444.175': {
              engine: 'chromium',
              fields: [
                {
                  cliFlag: '--fingerprint-platform',
                  defaultValue: 'windows',
                  group: 'core',
                  key: 'osPlatform',
                  label: 'OS platform',
                  options: [
                    { label: 'Windows', value: 'windows' },
                    { label: 'macOS', value: 'macos' },
                    { label: 'Linux', value: 'linux' },
                  ],
                  readOnly: false,
                  storage: 'typed',
                  widget: 'select',
                },
                {
                  cliFlag: '--fingerprint-gpu-vendor',
                  group: 'advanced',
                  key: 'gpuVendor',
                  label: 'GPU vendor (v142)',
                  options: [
                    {
                      label: 'Google Inc. (NVIDIA)',
                      value: 'Google Inc. (NVIDIA)',
                    },
                  ],
                  readOnly: false,
                  storage: 'custom_param',
                  widget: 'select',
                },
              ],
              versionFamily: 'legacy-142',
            },
          },
        };
      }
      if (path.includes('/proxies')) return [];
      return {
        browser: {
          fingerprintConfig: {},
          id: 'prf_new',
          name: 'Auto Profile',
          tags: [],
          workspaceId: 'local-default',
        },
        id: 'prf_new',
        name: 'Auto Profile',
        tags: [],
        workspaceId: 'local-default',
      };
    });
  });

  it('submits minimal auto payload with randomize:true and without hardcoded locale/hw on create', async () => {
    const cleanup = mountFormSheet(null);
    await nextTick();

    setInputValue('#browser-name', 'Auto Profile');
    await nextTick();

    // Auto mode hides custom ID & manual User-Agent override to keep fingerprint coherent
    expect(document.body.querySelector('#browser-id')).toBeNull();
    expect(document.body.querySelector('#browser-ua')).toBeNull();

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-network"]',
      )
      ?.click();
    await nextTick();

    expect(
      document.body.querySelector('[data-testid="browser-proxy-direct-hint"]'),
    ).not.toBeNull();

    document.body
      .querySelector<HTMLButtonElement>('button[type="submit"]')
      ?.click();

    await vi.waitFor(() => {
      const postCall = mockFetch.mock.calls.find(
        ([path, opts]) =>
          String(path).endsWith('/api/v1/browsers') && opts?.method === 'POST',
      );
      expect(postCall).toBeDefined();
      const body = JSON.parse(postCall?.[1]?.body);
      expect(body.name).toBe('Auto Profile');
      expect(body.randomize).toBe(true);
      expect(body.timezone).toBeUndefined();
      expect(body.userAgent).toBeUndefined();
      expect(body.fingerprintConfig).toEqual({
        osPlatform: undefined,
        webrtcMode: 'proxy_shielded',
      });
    });

    cleanup();
  });

  it('submits custom overrides and disableSpoofing targets when Custom mode is enabled', async () => {
    const cleanup = mountFormSheet(null);
    await nextTick();

    setInputValue('#browser-name', 'Custom Override');

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-fingerprint"]',
      )
      ?.click();
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="fp-mode-custom"]')
      ?.click();
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="fp-osVersion-custom-toggle"]',
      )
      ?.click();
    await nextTick();

    setInputValue('#browser-os-version', '14.0.0');
    setInputValue('#browser-res-w', '1600');
    setInputValue('#browser-res-h', '900');

    // Inline Seed randomize button sits directly next to #browser-seed
    const seedInput =
      document.body.querySelector<HTMLInputElement>('#browser-seed');
    expect(seedInput).not.toBeNull();
    expect(seedInput?.placeholder).toContain('field_seed_ph');
    document.body
      .querySelector<HTMLButtonElement>('[data-testid="fp-seed-randomize"]')
      ?.click();
    await nextTick();
    expect(Number(seedInput?.value)).toBeGreaterThanOrEqual(100_000);

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="fp-spoof-gpu"]')
      ?.click();
    await nextTick();

    // Manual User-Agent override is removed; disableSpoofing triggers exposure warning
    expect(document.body.querySelector('#browser-ua')).toBeNull();
    expect(
      document.body.querySelector('[data-testid="warn-disable-spoofing"]'),
    ).not.toBeNull();

    document.body
      .querySelector<HTMLButtonElement>('button[type="submit"]')
      ?.click();

    await vi.waitFor(() => {
      const postCall = mockFetch.mock.calls.find(
        ([path, opts]) =>
          String(path).endsWith('/api/v1/browsers') && opts?.method === 'POST',
      );
      expect(postCall).toBeDefined();
      const body = JSON.parse(postCall?.[1]?.body);
      expect(body.randomize).toBe(true);
      expect(body.fingerprintConfig.osPlatform).toBe('windows');
      expect(body.fingerprintConfig.osVersion).toBe('14.0.0');
      expect(body.fingerprintConfig.screenWidth).toBe(1600);
      expect(body.fingerprintConfig.screenHeight).toBe(900);
      expect(body.fingerprintConfig.disableSpoofing).toEqual(['gpu']);
    });

    cleanup();
  });

  it('renders legacy 142 customParams fields and preserves inactive customParams losslessly on Edit', async () => {
    const cleanup = mountFormSheet({
      createdAt: '2026-01-01T00:00:00Z',
      extensions: [],
      fingerprintConfig: {
        acceptLang: 'en-US,en;q=0.9',
        brand: 'Edge',
        brandVersion: '148.0.7778.215',
        customParams: {
          gpuVendor: 'NVIDIA',
        },
        deviceMemoryGb: 32,
        devicePixelRatio: 1.25,
        disableSpoofing: ['font'],
        hardwareConcurrency: 12,
        lang: 'en-US',
        noiseLevel: 'balanced',
        osPlatform: 'windows',
        osVersion: '15.0.0',
        screenHeight: 1080,
        screenWidth: 1920,
        seed: 987_654,
        webrtcMode: 'proxy_shielded',
      },
      groupName: 'default',
      id: 'prf_lossless',
      isDefault: false,
      isRunning: false,
      name: 'Original Edge',
      proxy: '',
      proxyId: null,
      runtimeVersion: '142.0.7444.175',
      startupFlags: [],
      startupUrls: [],
      tags: [],
      timezone: 'America/New_York',
      updatedAt: '2026-01-01T00:00:00Z',
      userAgent: 'Mozilla/5.0 Edge/148',
      workspaceId: 'local-default',
    });
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    setInputValue('#browser-name', 'Renamed Legacy');
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-fingerprint"]',
      )
      ?.click();
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="fp-custom-gpuVendor-custom-toggle"]',
      )
      ?.click();
    await nextTick();

    setInputValue('#browser-custom-gpuVendor', 'AMD Radeon');
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>('button[type="submit"]')
      ?.click();

    await vi.waitFor(() => {
      const patchCall = mockFetch.mock.calls.find(
        ([path, opts]) =>
          String(path).includes('/api/v1/browsers/prf_lossless') &&
          opts?.method === 'PATCH',
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall?.[1]?.body);
      expect(body.name).toBe('Renamed Legacy');
      expect(body.runtimeVersion).toBe('142.0.7444.175');
      expect(body.timezone).toBeNull();
      expect(body.fingerprintConfig).toMatchObject({
        acceptLang: 'en-US,en;q=0.9',
        brand: 'Edge',
        brandVersion: '148.0.7778.215',
        customParams: {
          gpuVendor: 'AMD Radeon',
        },
        deviceMemoryGb: 32,
        devicePixelRatio: 1.25,
        disableSpoofing: ['font'],
        hardwareConcurrency: 12,
        lang: 'en-US',
        noiseLevel: 'balanced',
        osPlatform: 'windows',
        osVersion: '15.0.0',
        screenHeight: 1080,
        screenWidth: 1920,
        seed: 987_654,
        webrtcMode: 'proxy_shielded',
      });
    });

    cleanup();
  });

  it('disables timezone selector in Direct mode and unlocks only when a proxy is configured', async () => {
    const cleanup = mountFormSheet({
      createdAt: '2026-01-01T00:00:00Z',
      extensions: [],
      fingerprintConfig: { osPlatform: 'windows', seed: 101 },
      groupName: 'default',
      id: 'prf_tz_dep',
      isDefault: false,
      isRunning: false,
      name: 'Direct Profile',
      proxy: '',
      proxyId: null,
      startupFlags: [],
      startupUrls: [],
      tags: [],
      timezone: '',
      updatedAt: '2026-01-01T00:00:00Z',
      userAgent: null,
      workspaceId: 'local-default',
    });
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-network"]',
      )
      ?.click();
    await nextTick();

    const tzEl = () =>
      document.body.querySelector<HTMLButtonElement>('#browser-tz');
    const tzCustomToggle = () =>
      document.body.querySelector<HTMLButtonElement>(
        '[data-testid="fp-timezone-custom-toggle"]',
      );
    expect(tzEl()).not.toBeNull();
    expect(tzEl()?.hasAttribute('disabled')).toBe(true);
    expect(tzCustomToggle()?.hasAttribute('disabled')).toBe(true);

    setInputValue('#browser-proxy', 'http://127.0.0.1:8080');
    await nextTick();
    expect(tzEl()?.hasAttribute('disabled')).toBe(false);
    expect(tzCustomToggle()?.hasAttribute('disabled')).toBe(false);

    setInputValue('#browser-proxy', '');
    await nextTick();
    expect(tzEl()?.hasAttribute('disabled')).toBe(true);
    expect(tzCustomToggle()?.hasAttribute('disabled')).toBe(true);

    cleanup();
  });

  it('preserves unset Auto fingerprint fields on Edit and submits extensions and startupFlags', async () => {
    const cleanup = mountFormSheet({
      createdAt: '2026-01-01T00:00:00Z',
      extensions: ['ublock'],
      fingerprintConfig: {
        webrtcMode: 'proxy_shielded',
      },
      groupName: 'default',
      id: 'prf_auto_keep',
      isDefault: false,
      isRunning: false,
      name: 'Auto Keep',
      proxy: null,
      proxyId: null,
      startupFlags: ['--mute-audio'],
      startupUrls: ['https://www.google.com'],
      tags: ['auto'],
      timezone: null,
      updatedAt: '2026-01-01T00:00:00Z',
      userAgent: null,
      workspaceId: 'local-default',
    });
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    // No disabled ID field cluttering form body
    expect(document.body.querySelector('#browser-id')).toBeNull();
    // All collapsible sections retain formState; startup & extension inputs live in Overview
    setInputValue('#browser-extensions', 'ublock, metamask');
    setInputValue('#browser-startup-flags', '--mute-audio --disable-gpu');
    await nextTick();

    expect(
      document.body.querySelector('[data-testid="warn-startup-flags"]'),
    ).not.toBeNull();

    document.body
      .querySelector<HTMLButtonElement>('button[type="submit"]')
      ?.click();

    await vi.waitFor(() => {
      const patchCall = mockFetch.mock.calls.find(
        ([path, opts]) =>
          String(path).includes('/api/v1/browsers/prf_auto_keep') &&
          opts?.method === 'PATCH',
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall?.[1]?.body);
      expect(body.extensions).toEqual(['ublock', 'metamask']);
      expect(body.startupFlags).toEqual(['--mute-audio', '--disable-gpu']);
      expect(body.fingerprintConfig.osPlatform).toBeUndefined();
      expect(body.fingerprintConfig.brand).toBeUndefined();
      expect(body.fingerprintConfig.hardwareConcurrency).toBeUndefined();
      expect(body.fingerprintConfig.devicePixelRatio).toBeUndefined();
      expect(body.fingerprintConfig.webrtcMode).toBe('proxy_shielded');
    });

    cleanup();
  });

  it('surfaces contextual risk warnings (WebRTC leak, hardware mismatch) and allows resetting legacy UA to auto', async () => {
    const cleanup = mountFormSheet({
      createdAt: '2026-01-01T00:00:00Z',
      extensions: [],
      fingerprintConfig: {
        devicePixelRatio: 1,
        osPlatform: 'macos',
        webrtcMode: 'default',
      },
      groupName: 'default',
      id: 'prf_risks',
      isDefault: false,
      isRunning: false,
      name: 'Risky Profile',
      proxy: 'http://127.0.0.1:8080',
      proxyId: null,
      startupFlags: [],
      startupUrls: [],
      tags: [],
      timezone: 'America/New_York',
      updatedAt: '2026-01-01T00:00:00Z',
      userAgent: 'Mozilla/5.0 Stale/120',
      workspaceId: 'local-default',
    });
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    // Network section alerts when proxy + WebRTC default + manual timezone are active
    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-network"]',
      )
      ?.click();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="warn-webrtc-leak"]'),
    ).not.toBeNull();
    expect(
      document.body.querySelector('[data-testid="warn-proxy-locale-mismatch"]'),
    ).not.toBeNull();

    // Fingerprint section alerts for legacy manual UA & macOS + 1x DPR mismatch
    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-fingerprint"]',
      )
      ?.click();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="warn-hw-mismatch"]'),
    ).not.toBeNull();
    expect(
      document.body.querySelector('[data-testid="warn-legacy-ua"]'),
    ).not.toBeNull();

    // Resetting legacy UA clears manual UA to null on PATCH
    document.body
      .querySelector<HTMLButtonElement>('[data-testid="reset-legacy-ua-btn"]')
      ?.click();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="warn-legacy-ua"]'),
    ).toBeNull();

    document.body
      .querySelector<HTMLButtonElement>('button[type="submit"]')
      ?.click();

    await vi.waitFor(() => {
      const patchCall = mockFetch.mock.calls.find(
        ([path, opts]) =>
          String(path).includes('/api/v1/browsers/prf_risks') &&
          opts?.method === 'PATCH',
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall?.[1]?.body);
      expect(body.userAgent).toBeNull();
    });

    cleanup();
  });

  it('shows coherent summary card in Preset mode, keeps Language accessible in Auto mode, and applies probed proxy region', async () => {
    mockFetch.mockImplementation(
      async (path: string, _opts?: { method?: string }) => {
        if (path.includes('/presets')) {
          return [
            {
              browserBrand: 'Chrome',
              deviceMemoryGb: 16,
              devicePixelRatio: 2,
              hardwareConcurrency: 10,
              id: 'macbook_pro_14',
              label: 'MacBook Pro 14 (M3)',
              osPlatform: 'macos',
              osVersion: '15.3.0',
              screenHeight: 982,
              screenWidth: 1512,
              secChUa: '"Chromium";v="148"',
              secChUaMobile: false,
              secChUaPlatform: '"macOS"',
              userAgent: 'Mozilla/5.0 Mac',
            },
          ];
        }
        if (path.includes('/probe')) {
          return {
            alive: true,
            country: 'US',
            egressIp: '198.51.100.10',
            protocol: 'http',
            rttMs: 42,
          };
        }
        if (path.includes('/drivers')) {
          return { activeVersion: '148.0.7778.215', releases: [], schemas: {} };
        }
        if (path.includes('/proxies')) return [];
        return {
          browser: {
            fingerprintConfig: {},
            id: 'prf_preset_geo',
            name: 'Preset Geo',
            tags: [],
            workspaceId: 'local-default',
          },
          id: 'prf_preset_geo',
          name: 'Preset Geo',
          tags: [],
          workspaceId: 'local-default',
        };
      },
    );

    const cleanup = mountFormSheet(null);
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    setInputValue('#browser-name', 'Preset Geo');

    // Network & Locale section keeps Language accessible even when Fingerprint is Auto
    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-network"]',
      )
      ?.click();
    await nextTick();
    expect(document.body.querySelector('#browser-lang')).not.toBeNull();
    // Accept-Language stays hidden until Custom/Edit mode
    expect(document.body.querySelector('#browser-accept-lang')).toBeNull();

    setInputValue('#browser-proxy', 'http://198.51.100.10:8080');
    await nextTick();

    const testProxyBtn = [...document.body.querySelectorAll('button')].find(
      (b) => b.textContent?.includes('test_proxy_btn'),
    );
    testProxyBtn?.click();
    await vi.waitFor(() => {
      expect(
        document.body.querySelector('[data-testid="apply-proxy-region-btn"]'),
      ).not.toBeNull();
    });

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="apply-proxy-region-btn"]',
      )
      ?.click();
    await nextTick();

    // Switch Fingerprint to Preset mode -> auto-picks preset, shows summary card, hides manual inputs
    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="schema-section-toggle-sec-fingerprint"]',
      )
      ?.click();
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="fp-mode-preset"]')
      ?.click();
    await nextTick();

    const summaryCard = document.body.querySelector(
      '[data-testid="preset-summary-card"]',
    );
    expect(summaryCard?.textContent).toContain('MacBook Pro 14 (M3)');
    expect(document.body.querySelector('#browser-seed')).toBeNull();

    document.body
      .querySelector<HTMLButtonElement>('button[type="submit"]')
      ?.click();

    await vi.waitFor(() => {
      const postCall = mockFetch.mock.calls.find(
        ([path, opts]) =>
          String(path).endsWith('/api/v1/browsers') && opts?.method === 'POST',
      );
      expect(postCall).toBeDefined();
      const body = JSON.parse(postCall?.[1]?.body);
      expect(body.preset).toBe('macbook_pro_14');
      expect(body.timezone).toBe('America/New_York');
      expect(body.fingerprintConfig.lang).toBe('en-US');
      expect(body.fingerprintConfig.acceptLang).toBe('en-US,en;q=0.9');
    });

    cleanup();
  });
});

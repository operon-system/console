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
      api: { daemonPort: 8765, localDaemonFetch: mockFetch },
      events: { navigate: vi.fn(), notify: vi.fn(), openLoginModal: vi.fn() },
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
    resetFallbackQueryClient();
    vi.clearAllMocks();
    mockFetch.mockImplementation(async (path: string) => {
      if (path.includes('/presets')) return [];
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
            isOnline: false,
            name: 'Custom Profile',
            proxy: '',
            proxyId: 'px_pool_1',
            source: 'local',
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
            isOnline: false,
            name: 'Pool Profile',
            proxy: 'http://stale-custom:9999',
            proxyId: 'px_pool_1',
            source: 'local',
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

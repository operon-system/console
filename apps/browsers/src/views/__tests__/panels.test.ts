import { createApp, h, nextTick, reactive, ref } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProfileProxyField from '../../components/browsers/profile-proxy-field.vue';
import TrashPanel from '../../components/browsers/trash-panel.vue';
import ProxiesPanel from '../../components/proxies/proxies-panel.vue';
import { runSettledBatch } from '../../composables/batch-runner';
import { useProxiesStore } from '../../stores/proxies';

const mockFetch = vi.fn();
const mockNotify = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      events: { navigate: vi.fn(), notify: mockNotify },
      workspace: reactive({
        activeId: 'local-default',
        activeName: 'Local Workspace',
        activeSlug: 'local',
        isLoading: false,
        items: [],
      }),
    }),
    useGatewayHeartbeat: () => ({
      checkNow: vi.fn(),
      isHealthy: ref(true),
      isInitialChecking: ref(false),
    }),
  };
});

describe('trash and proxies panels with OperonVxeGrid', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mounts TrashPanel and renders trashed profile slots', async () => {
    mockFetch.mockResolvedValue([
      {
        createdAt: '2026-01-01T00:00:00Z',
        deletedAt: '2026-02-01T00:00:00Z',
        extensions: [],
        id: 'prf_trash_1',
        isDefault: false,
        isRunning: false,
        name: 'Archived Profile',
        proxy: 'socks5://127.0.0.1:9050',
        startupFlags: [],
        tags: [],
        workspaceId: 'local-default',
      },
    ]);

    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(TrashPanel) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.use(VueQueryPlugin, {
      queryClient: new QueryClient({
        defaultOptions: { queries: { retry: false } },
      }),
    });
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);

    await vi.waitFor(() => {
      expect(host.textContent).toContain('Archived Profile');
      expect(host.textContent).toContain('socks5://127.0.0.1:9050');
    });
    expect(host.querySelector('[data-slot="card"]')).toBeNull();
    expect(errors).toEqual([]);

    app.unmount();
    host.remove();
  });

  it('mounts ProxiesPanel and renders proxy pool slots', async () => {
    mockFetch.mockResolvedValue([
      {
        countryCode: 'US',
        displayUri: 'socks5://proxy.example:1080',
        host: 'proxy.example',
        id: 'px_1',
        latencyMs: 42,
        name: 'US Exit',
        port: 1080,
        protocol: 'socks5',
        status: 'alive',
      },
    ]);

    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({ render: () => h(ProxiesPanel) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.use(VueQueryPlugin, {
      queryClient: new QueryClient({
        defaultOptions: { queries: { retry: false } },
      }),
    });
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);

    await vi.waitFor(() => {
      expect(host.textContent).toContain('US Exit');
      expect(host.textContent).toContain('socks5://proxy.example:1080');
      expect(host.textContent).toContain('42ms');
    });
    expect(host.querySelector('[data-slot="card"]')).toBeNull();
    expect(errors).toEqual([]);

    app.unmount();
    host.remove();
  });

  it('runSettledBatch surfaces partial warnings and errors instead of swallowing rejections', async () => {
    const notifications: Array<{ msg: string; severity: string }> = [];
    const partial = await runSettledBatch({
      eligible: ['a', 'b'],
      formatMessage: (ok, total) => `${ok}/${total}`,
      notify: (severity, msg) => notifications.push({ msg, severity }),
      runMany: async (id) => {
        if (id === 'b') throw new Error('boom');
        return 'ok';
      },
    });
    expect(partial).toEqual({ failed: 1, succeeded: 1, total: 2 });
    expect(notifications[0]).toEqual({ msg: '1/2', severity: 'warning' });

    const allFail = await runSettledBatch({
      eligible: ['x', 'y'],
      formatMessage: (ok, total) => `${ok}/${total}`,
      notify: (severity, msg) => notifications.push({ msg, severity }),
      runMany: async () => {
        throw new Error('fail');
      },
    });
    expect(allFail).toEqual({ failed: 2, succeeded: 0, total: 2 });
    expect(notifications[1]).toEqual({ msg: '0/2', severity: 'error' });
  });

  it('probes selected proxy pool entry inside ProfileProxyField and applies matched region', async () => {
    mockFetch.mockImplementation(async (endpoint?: string) => {
      if (endpoint?.startsWith('/api/v1/proxies/px_pool_jp/probe')) {
        return {
          countryCode: 'JP',
          createdAt: '2026-01-01T00:00:00Z',
          displayUri: 'socks5://jp.proxy:1080',
          hasPassword: false,
          host: 'jp.proxy',
          id: 'px_pool_jp',
          isActive: true,
          latencyMs: 35,
          name: 'Tokyo Exit',
          port: 1080,
          protocol: 'socks5',
          status: 'alive',
          tags: [],
          updatedAt: '2026-01-01T00:00:00Z',
          workspaceId: 'local-default',
        };
      }
      return [
        {
          countryCode: 'JP',
          createdAt: '2026-01-01T00:00:00Z',
          displayUri: 'socks5://jp.proxy:1080',
          hasPassword: false,
          host: 'jp.proxy',
          id: 'px_pool_jp',
          isActive: true,
          latencyMs: null,
          name: 'Tokyo Exit',
          port: 1080,
          protocol: 'socks5',
          status: 'unknown',
          tags: [],
          updatedAt: '2026-01-01T00:00:00Z',
          workspaceId: 'local-default',
        },
      ];
    });

    const updates: Array<[string, unknown]> = [];
    const form = reactive({ proxy: '', proxyId: 'px_pool_jp' });
    const pinia = createPinia();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(ProfileProxyField, {
          form,
          setFieldValue: (k: string, v: unknown) => {
            updates.push([k, v]);
            (form as Record<string, unknown>)[k] = v;
          },
        }),
    });
    app.use(pinia);
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);

    const proxiesStore = useProxiesStore(pinia);
    await proxiesStore.fetchProxies();
    await nextTick();

    const probeBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="profile-probe-proxy-btn"]',
    );
    expect(probeBtn).not.toBeNull();
    expect(probeBtn?.disabled).toBe(false);
    probeBtn?.click();

    await vi.waitFor(() => {
      expect(
        host.querySelector('[data-testid="apply-proxy-region-btn"]'),
      ).not.toBeNull();
    });

    host
      .querySelector<HTMLButtonElement>(
        '[data-testid="apply-proxy-region-btn"]',
      )
      ?.click();
    await nextTick();

    expect(updates).toEqual([
      ['timezone', 'Asia/Tokyo'],
      ['fp__lang', 'ja-JP'],
      ['fp__acceptLang', 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7'],
    ]);

    app.unmount();
    host.remove();
  });
});

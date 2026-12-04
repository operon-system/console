import { createApp, h, reactive, ref } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TrashPanel from '../../components/browsers/trash-panel.vue';
import ProxiesPanel from '../../components/proxies/proxies-panel.vue';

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
        items: [],
      }),
    }),
    useDaemonHeartbeat: () => ({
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
        isOnline: false,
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
});

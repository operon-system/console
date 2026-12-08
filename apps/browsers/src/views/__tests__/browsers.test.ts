import { createApp, h, nextTick, reactive, ref } from 'vue';

import {
  createClientVxeFetcher,
  SecondarySidebarHost,
  setupOperonVxeTable,
} from '@operon/common-ui';
import { registerSecondarySidebarHost } from '@operon/kernel';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BatchCreateDialog from '../../components/browsers/batch-create-dialog.vue';
import {
  createBrowserFacetExtractors,
  createBrowserFilterFields,
  formatActivityDisplay,
} from '../../components/browsers/columns';
import { useBrowsersStore } from '../../stores/browsers';
import BrowsersView from '../browsers.vue';

const mockFetch = vi.fn();
const mockWorkspaceState = reactive({
  activeId: 'local-default',
  activeName: 'Local Workspace',
  activeSlug: 'local',
  isLoading: false,
  items: [],
});

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { daemonPort: 8765, localDaemonFetch: mockFetch },
      events: { navigate: vi.fn(), notify: vi.fn() },
      workspace: mockWorkspaceState,
    }),
    useDaemonHeartbeat: () => ({
      checkNow: vi.fn(),
      isHealthy: ref(true),
      isInitialChecking: ref(false),
    }),
  };
});

const sampleBrowsers = [
  {
    createdAt: '2026-01-01T00:00:00Z',
    extensions: [],
    fingerprintConfig: {
      deviceMemoryGb: 16,
      hardwareConcurrency: 8,
      osPlatform: 'windows',
      seed: 101,
    },
    groupName: 'marketing',
    id: 'prf_1',
    isDefault: true,
    isRunning: false,
    name: 'Marketing Profile',
    proxy: 'socks5://user:secret@127.0.0.1:1080',
    startupFlags: [],
    tags: ['sea'],
    workspaceId: 'local-default',
    timezone: 'UTC',
    updatedAt: '2026-01-01T00:00:00Z',
    userAgent: null,
  },
  {
    activeTitle: 'Google',
    activeUrl: 'https://www.google.com/search?q=operon',
    createdAt: '2026-01-02T00:00:00Z',
    debuggingPort: 61_139,
    extensions: [],
    tabCount: 2,
    fingerprintConfig: {
      deviceMemoryGb: 8,
      hardwareConcurrency: 4,
      osPlatform: 'macos',
      seed: 202,
    },
    groupName: 'qa',
    id: 'prf_2',
    isDefault: false,
    isRunning: true,
    name: 'QA Running',
    proxy: null,
    startupFlags: [],
    tags: ['vip'],
    workspaceId: 'local-default',
    timezone: 'UTC',
    updatedAt: '2026-01-02T00:00:00Z',
    userAgent: null,
  },
];

describe('browsers view with shared DataTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockImplementation(async (endpoint?: string) => {
      if (endpoint === '/api/v1/browsers/grid/tile') {
        return {
          columns: 2,
          failed: 0,
          mode: 'auto',
          rows: 1,
          tiled: 1,
        };
      }
      if (endpoint?.startsWith('/api/v1/browsers/activity')) {
        return { items: [], total: 0 };
      }
      return sampleBrowsers;
    });
  });

  it('mounts KPI preset cards, DataTable toolbar, pagination, and profile rows', async () => {
    const errors: unknown[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const app = createApp({ render: () => h(BrowsersView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.config.errorHandler = (err) => errors.push(err);
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();

    expect(errors).toEqual([]);
    expect(host.querySelector('tbody')?.querySelectorAll('tr').length).toBe(2);
    expect(host.querySelector('thead')?.textContent).toContain(
      'browsers.col_activity',
    );
    expect(host.querySelector('thead')?.textContent).toContain(
      'browsers.col_last_active',
    );
    expect(host.querySelector('thead')?.textContent).not.toContain(
      'browsers.col_port',
    );
    expect(host.querySelector('thead')?.textContent).not.toContain(
      'browsers.col_pid',
    );
    expect(host.textContent).toContain('browsers.cmd_tab_trash');
    expect(host.textContent).toContain('browsers.cmd_tab_activity');
    expect(host.textContent).toContain('Marketing Profile');
    expect(host.textContent).toContain('QA Running');
    expect(host.textContent).toContain('marketing');
    expect(host.textContent).toContain('browsers.activity_browsing');
    expect(host.textContent).toContain('socks5://***@127.0.0.1:1080');
    expect(host.textContent).not.toContain('user:secret');
    expect(host.textContent).toContain('Rows per page');

    expect(formatActivityDisplay(sampleBrowsers[0] as any)).toEqual({
      label: '',
      title: '',
    });
    expect(formatActivityDisplay(sampleBrowsers[1] as any).label).toBe(
      'browsers.activity_browsing',
    );
    expect(formatActivityDisplay(sampleBrowsers[1] as any).title).toBe(
      'Google · https://www.google.com/search?q=operon browsers.activity_tabs_note',
    );
    expect(
      formatActivityDisplay({
        activeTitle: 'Docs',
        activeUrl: 'https://example.com/docs',
        isRunning: false,
        lastActivityAt: '2026-12-04 09:00:00',
      } as any),
    ).toEqual({
      label: 'example.com/docs',
      title: 'Docs · https://example.com/docs · 2026-12-04 09:00:00',
    });

    // Command Center HUD omits redundant Live Panel button; SecondarySidebarPortal teleports into SecondarySidebarHost
    expect(
      host.querySelector('[data-testid="browsers-live-panel-btn"]'),
    ).toBeNull();
    expect(host.textContent).toContain('browsers.cmd_tab_profiles');
    expect(host.textContent).toContain('browsers.drivers_btn');
    expect(document.body.textContent).not.toContain('browsers.cmd_sse_stream');

    const auxHost = document.createElement('div');
    document.body.append(auxHost);
    const auxOpen = ref(true);
    const unregisterHost = registerSecondarySidebarHost({
      close: () => {
        auxOpen.value = false;
      },
      isOpen: () => auxOpen.value,
      open: () => {
        auxOpen.value = true;
      },
      toggle: () => {
        auxOpen.value = !auxOpen.value;
      },
    });
    const auxApp = createApp({ render: () => h(SecondarySidebarHost) });
    auxApp.mount(auxHost);
    await nextTick();
    await nextTick();

    expect(auxHost.textContent).toContain('browsers.cmd_sse_stream');

    unregisterHost();
    auxApp.unmount();
    auxHost.remove();
    await nextTick();

    let profileLink: HTMLButtonElement | undefined;
    await vi.waitFor(() => {
      profileLink = [
        ...host.querySelectorAll<HTMLButtonElement>('tbody button'),
      ].find((btn) => btn.textContent?.includes('Marketing Profile'));
      expect(profileLink).toBeDefined();
    });

    const tileBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="tile-windows-btn"]',
    );
    expect(tileBtn).not.toBeNull();
    expect(tileBtn?.disabled).toBe(false);
    tileBtn?.click();
    await nextTick();
    await vi.waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/v1/browsers/grid/tile',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    profileLink?.click();
    await nextTick();
    await nextTick();

    const sheet = document.body.querySelector('[role="dialog"]');
    expect(sheet?.textContent).toContain('common.edit');
    expect(sheet?.innerHTML).toContain('px-6 py-5');
    expect(sheet?.querySelector('[aria-label="common.close"]')).not.toBeNull();
    expect(
      sheet?.querySelector('[title="browsers.detail_copy_id"]'),
    ).not.toBeNull();

    // Edit opens responsive Sheet instead of centered Dialog
    const editBtn = [
      ...document.body.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] button',
      ),
    ].find((btn) => btn.textContent?.includes('common.edit'));
    editBtn?.click();
    await nextTick();
    await nextTick();

    const editSheet = document.body.querySelector('[role="dialog"]');
    expect(editSheet?.textContent).toContain('browsers.form_edit_title');
    expect(editSheet?.innerHTML).toContain('px-5 py-4');

    app.unmount();
    host.remove();
  });

  it('builds dynamic filter fields and multi-value facet extractors matching all browser profile columns', async () => {
    const richProfiles = [
      {
        ...sampleBrowsers[0]!,
        extensions: ['ublock', 'metamask'],
        lastActivityAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        pid: null,
        timezone: 'Asia/Ho_Chi_Minh',
      },
      {
        ...sampleBrowsers[1]!,
        extensions: [],
        lastActivityAt: '2025-01-01 00:00:00',
        pid: 4242,
        timezone: 'America/Los_Angeles',
      },
    ];

    const fields = createBrowserFilterFields(richProfiles as any);
    expect(fields.map((f) => f.columnId)).toEqual([
      'status',
      'activity',
      'lastActivityAt',
      'proxy',
      'groupName',
      'platform',
      'debuggingPort',
      'pid',
      'cpuCores',
      'memoryGb',
      'tags',
      'extensions',
      'isDefault',
      'timezone',
    ]);

    expect(
      fields.find((f) => f.columnId === 'proxy')?.options.map((o) => o.value),
    ).toEqual(['proxied', 'direct', 'socks5']);
    expect(
      fields
        .find((f) => f.columnId === 'cpuCores')
        ?.options.map((o) => o.value),
    ).toEqual(['4', '8']);
    expect(
      fields.find((f) => f.columnId === 'tags')?.options.map((o) => o.value),
    ).toEqual(['sea', 'vip']);
    expect(
      fields
        .find((f) => f.columnId === 'extensions')
        ?.options.map((o) => o.value),
    ).toEqual(['metamask', 'ublock', '__none__']);

    const fetcher = createClientVxeFetcher({
      facetExtractors: createBrowserFacetExtractors(),
      getSource: () => richProfiles as any[],
    });

    const byExt = await fetcher({
      filters: { extensions: ['metamask'] },
      keyword: '',
      page: 1,
      pageSize: 10,
    });
    expect(byExt.items.map((p) => p.id)).toEqual(['prf_1']);

    const byScheme = await fetcher({
      filters: { proxy: ['socks5'] },
      keyword: '',
      page: 1,
      pageSize: 10,
    });
    expect(byScheme.items.map((p) => p.id)).toEqual(['prf_1']);

    const byRecent = await fetcher({
      filters: { lastActivityAt: ['24h'] },
      keyword: '',
      page: 1,
      pageSize: 10,
    });
    expect(byRecent.items.map((p) => p.id)).toEqual(['prf_1']);

    const byPid = await fetcher({
      filters: { pid: ['4242'] },
      keyword: '',
      page: 1,
      pageSize: 10,
    });
    expect(byPid.items.map((p) => p.id)).toEqual(['prf_2']);
  });

  it('launches selected profiles sequentially via staggered queue and captures 429 skip reasons', async () => {
    let activeCalls = 0;
    let peakConcurrency = 0;
    const launchOrder: string[] = [];

    mockFetch.mockImplementation(
      async (endpoint: string, init?: RequestInit) => {
        if (endpoint === '/api/v1/browsers/settings') {
          return { resources: { launchStaggerMs: 10 } };
        }
        if (endpoint.startsWith('/api/v1/browsers?')) {
          return sampleBrowsers;
        }
        if (endpoint.endsWith('/session') && init?.method === 'POST') {
          activeCalls += 1;
          peakConcurrency = Math.max(peakConcurrency, activeCalls);
          const id = endpoint.split('/')[4] ?? '';
          launchOrder.push(id);
          await new Promise((r) => setTimeout(r, 5));
          activeCalls -= 1;
          if (id === 'prf_3') {
            throw Object.assign(
              new Error(
                'Max concurrent browser sessions reached (2/2 active).',
              ),
              { status: 429 },
            );
          }
          return { browserId: id, status: 'success' };
        }
        return {};
      },
    );

    const pinia = createPinia();
    const queryClient = new QueryClient();
    let store!: ReturnType<typeof useBrowsersStore>;
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      setup() {
        store = useBrowsersStore();
        return () => h('div');
      },
    });
    app.use(pinia);
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);

    const targets = [
      { ...sampleBrowsers[0]!, id: 'prf_1', isRunning: false },
      { ...sampleBrowsers[0]!, id: 'prf_2', isRunning: false },
      { ...sampleBrowsers[0]!, id: 'prf_3', isRunning: false },
    ];
    const promise = store.batchLaunchSelected(targets as any);
    await vi.waitFor(() => {
      expect(launchOrder.length).toBeGreaterThanOrEqual(1);
    });
    const res = await promise;

    expect(peakConcurrency).toBe(1);
    expect(launchOrder).toEqual(['prf_1', 'prf_2', 'prf_3']);
    expect(res.started).toBe(2);
    expect(res.skippedCap).toBe(1);
    expect(res.skipReasons[0]).toContain(
      'Max concurrent browser sessions reached',
    );
    expect(store.queuedIds).toEqual([]);

    app.unmount();
    host.remove();
  });

  it('submits expanded batch create fields including prefix, group, tags, driver, proxies, and startupUrls', async () => {
    const submitted: any[] = [];
    const pinia = createPinia();
    const queryClient = new QueryClient();
    const open = ref(true);
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(BatchCreateDialog, {
          onSubmit: (payload: any) => submitted.push(payload),
          'onUpdate:open': (v: boolean) => {
            open.value = v;
          },
          open: open.value,
          presets: [],
        }),
    });
    app.use(pinia);
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);
    await nextTick();
    await nextTick();

    const setVal = (selector: string, val: string) => {
      const el = document.body.querySelector<
        HTMLInputElement | HTMLTextAreaElement
      >(selector);
      expect(el).not.toBeNull();
      if (!el) return;
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };

    setVal('#batch-count', '10');
    setVal('#batch-prefix', 'Shopee');
    setVal('#batch-group', 'marketing');
    setVal('#batch-tags', 'q4, vn');
    document.body
      .querySelector<HTMLButtonElement>('[data-testid="batch-advanced-toggle"]')
      ?.click();
    await nextTick();
    setVal('#batch-startup-urls', 'https://www.google.com, https://iphey.com');
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="browsers-batch-submit"]')
      ?.click();
    await nextTick();

    expect(submitted).toHaveLength(1);
    expect(submitted[0]).toMatchObject({
      count: 10,
      groupName: 'marketing',
      namePrefix: 'Shopee',
      osPlatform: 'auto',
      startupUrls: ['https://www.google.com', 'https://iphey.com'],
      tags: ['q4', 'vn'],
      webrtcMode: 'proxy_shielded',
    });

    app.unmount();
    host.remove();
  });
});

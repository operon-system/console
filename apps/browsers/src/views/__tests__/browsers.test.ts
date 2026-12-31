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
  createBrowserBulkActionGroups,
  createBrowserSingleActionGroups,
} from '../../components/browsers/browser-actions';
import {
  buildPoolProxyMap,
  collectWorkspaceGroupAndTagStats,
  createBrowserFacetExtractors,
  createBrowserFilterFields,
  createBrowsersGridOptions,
  createBrowserToggleColumns,
  DEFAULT_BROWSER_COLUMN_VISIBILITY,
  extractProxyFacets,
  formatActivityDisplay,
  isProfileProxied,
  resolveProfileProxyLabel,
} from '../../components/browsers/columns';
import StealthAuditDialog from '../../components/browsers/stealth-audit-dialog.vue';
import { parseDriverFailureMessage } from '../../composables/use-browser-actions';
import { useBrowsersStore } from '../../stores/browsers';
import BrowsersView from '../browsers.vue';

const mockFetch = vi.fn();
const mockNotifyPush = vi.fn();
const mockIsHealthy = ref(true);
const mockIsInitialChecking = ref(false);
const mockGatewayStatus = ref<'checking' | 'healthy' | 'unreachable'>(
  'healthy',
);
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
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      events: { navigate: vi.fn(), notify: vi.fn() },
      notifications: {
        getPermission: async () => 'default',
        platform: 'web',
        push: mockNotifyPush,
        requestPermission: async () => 'default',
      },
      workspace: mockWorkspaceState,
    }),
    useGatewayHeartbeat: () => ({
      checkNow: vi.fn(),
      isHealthy: mockIsHealthy,
      isInitialChecking: mockIsInitialChecking,
      status: mockGatewayStatus,
    }),
  };
});

const firstSampleBrowser = {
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
};

const secondSampleBrowser = {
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
};

const sampleBrowsers = [firstSampleBrowser, secondSampleBrowser];

describe('browsers view with shared DataTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsHealthy.value = true;
    mockIsInitialChecking.value = false;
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
      if (endpoint?.startsWith('/api/v1/proxies')) {
        return [];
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
    expect(
      host.querySelector('[data-testid="vxe-grid-footer"]'),
    ).not.toBeNull();
    expect(host.textContent).not.toContain('Rows per page');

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

    // VS-Code style compact footer status bar hosts clickable preset metrics inside the grid surface
    const gridFooter = host.querySelector('[data-testid="vxe-grid-footer"]');
    expect(gridFooter).not.toBeNull();
    const runningMetricBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="metric-footer-running"]',
    );
    expect(runningMetricBtn).not.toBeNull();
    runningMetricBtn?.click();
    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();

    expect(host.querySelector('tbody')?.querySelectorAll('tr').length).toBe(1);
    expect(runningMetricBtn?.getAttribute('aria-pressed')).toBe('true');

    runningMetricBtn?.click();
    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();
    expect(host.querySelector('tbody')?.querySelectorAll('tr').length).toBe(2);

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

    const gridTrigger = host.querySelector<HTMLButtonElement>(
      '[data-testid="grid-teleport-trigger"]',
    );
    expect(gridTrigger).not.toBeNull();
    expect(gridTrigger?.disabled).toBe(false);
    gridTrigger?.click();
    await nextTick();
    const previewTileBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="grid-teleport-preview-btn"]',
    );
    expect(previewTileBtn).not.toBeNull();
    await vi.waitFor(() => {
      expect(previewTileBtn?.disabled).toBe(false);
    });
    previewTileBtn?.click();
    await nextTick();
    await vi.waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/v1/browsers/grid/tile',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    gridTrigger?.click();
    await nextTick();

    profileLink?.click();
    await nextTick();
    await nextTick();

    // Clicking profile row opens unified editable SchemaSheet directly (no redundant view mode)
    const sheet = document.body.querySelector('[role="dialog"]');
    expect(sheet?.innerHTML).toContain('px-5 py-4');
    expect(sheet?.querySelector('[aria-label="common.close"]')).not.toBeNull();
    expect(
      sheet?.querySelector('[title="browsers.detail_copy_id"]'),
    ).not.toBeNull();
    expect(
      sheet?.querySelector('[data-testid="profile-sheet-more-btn"]'),
    ).not.toBeNull();
    expect(sheet?.querySelector<HTMLInputElement>('#browser-name')?.value).toBe(
      'Marketing Profile',
    );
    expect(
      sheet?.querySelector('form button[type="submit"]')?.textContent,
    ).toContain('common.save');

    app.unmount();
    host.remove();
  });

  it('builds dynamic filter fields and multi-value facet extractors matching all browser profile columns', async () => {
    const richFirst = {
      ...firstSampleBrowser,
      extensions: ['ublock', 'metamask'],
      lastActivityAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      pid: null,
      timezone: 'Asia/Ho_Chi_Minh',
    };
    const richSecond = {
      ...secondSampleBrowser,
      extensions: [],
      lastActivityAt: '2025-01-01 00:00:00',
      pid: 4242,
      timezone: 'America/Los_Angeles',
    };
    const richProfiles = [richFirst, richSecond];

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
      'lang',
      'timezone',
      'runtimeVersion',
      'osVersion',
      'screenResolution',
      'webrtcMode',
      'noiseLevel',
      'brand',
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

    const taxonomy = collectWorkspaceGroupAndTagStats([
      { ...richFirst, groupName: 'Marketing', tags: ['VIP', 'sea'] },
      {
        ...richSecond,
        groupName: 'marketing',
        tags: ['vip', 'checkout'],
      },
    ] as any);
    expect(taxonomy.groupOptions.map((g) => g.value)).toEqual([
      'default',
      'Marketing',
    ]);
    expect(taxonomy.tagSuggestions.map((t) => `${t.value}:${t.badge}`)).toEqual(
      ['vip:2', 'checkout:1', 'sea:1'],
    );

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
      { ...firstSampleBrowser, id: 'prf_1', isRunning: false },
      { ...firstSampleBrowser, id: 'prf_2', isRunning: false },
      { ...firstSampleBrowser, id: 'prf_3', isRunning: false },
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

  it('submits expanded batch create fields including prefix, group, tags, extensions, and startupUrls via store', async () => {
    const savedCalls: Array<{
      created: unknown[];
      launchAfterCreate: boolean;
    }> = [];
    const pinia = createPinia();
    const queryClient = new QueryClient();
    const open = ref(true);
    const host = document.createElement('div');
    document.body.append(host);

    mockFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/api/v1/browsers/batch' && init?.method === 'POST') {
        return {
          count: 10,
          created: [{ id: 'prf_batch_1', name: 'Shopee 1' }],
          success: true,
        };
      }
      if (path.includes('/drivers')) {
        return { activeVersion: '148.0.7778.215', releases: [], schemas: {} };
      }
      return [];
    });

    const app = createApp({
      render: () =>
        h(BatchCreateDialog, {
          onSaved: (created: unknown[], launchAfterCreate: boolean) =>
            savedCalls.push({ created, launchAfterCreate }),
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

    const groupBtn =
      document.body.querySelector<HTMLButtonElement>('#batch-group');
    expect(groupBtn).not.toBeNull();
    groupBtn?.click();
    await nextTick();
    await nextTick();
    const cmdInput = document.body.querySelector<HTMLInputElement>(
      '[data-slot="command-input"]',
    );
    expect(cmdInput).not.toBeNull();
    if (cmdInput) {
      cmdInput.value = 'marketing';
      cmdInput.dispatchEvent(new Event('input', { bubbles: true }));
      await nextTick();
      await nextTick();
    }
    const createGroupItem = [
      ...document.body.querySelectorAll<HTMLElement>(
        '[data-slot="command-item"]',
      ),
    ].find((el) => el.textContent?.includes('marketing'));
    expect(createGroupItem).toBeDefined();
    createGroupItem?.click();

    setVal('#batch-tags', 'q4, vn');
    setVal('#batch-extensions', 'ext_a, ext_b');
    setVal(
      '#batch-startup-urls',
      'https://www.google.com, https://example.com',
    );
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="browsers-batch-submit"]')
      ?.click();
    await new Promise((r) => setTimeout(r, 30));
    await nextTick();

    const batchCall = mockFetch.mock.calls.find(
      ([path, init]) =>
        path === '/api/v1/browsers/batch' && init?.method === 'POST',
    );
    expect(batchCall).toBeDefined();
    const parsedBody = JSON.parse(String(batchCall?.[1]?.body || '{}'));
    expect(parsedBody).toMatchObject({
      count: 10,
      extensions: ['ext_a', 'ext_b'],
      groupName: 'marketing',
      namePrefix: 'Shopee',
      osPlatform: 'auto',
      startupUrls: ['https://www.google.com', 'https://example.com'],
      tags: ['q4', 'vn'],
      webrtcMode: 'proxy_shielded',
    });
    expect(savedCalls).toHaveLength(1);
    expect(open.value).toBe(false);

    app.unmount();
    host.remove();
  });

  it('builds consistent 1:1 DRY single & bulk action surfaces across row, sheet, context-menu, and vxe-bulk-trigger', () => {
    const workspaces = [{ id: 'ws-2', name: 'Growth', slug: 'growth' }];
    const executor = {
      availableTargetWorkspaces: () => workspaces,
      batchLaunch: vi.fn(),
      batchNavigate: vi.fn(),
      batchStop: vi.fn(),
      clearStorage: vi.fn(),
      clearStorageBatch: vi.fn(),
      copyCliCommand: vi.fn(),
      duplicate: vi.fn(),
      duplicateBatch: vi.fn(),
      exportCsv: vi.fn(),
      focusProfile: vi.fn(),
      inspectStealth: vi.fn(),
      inspectStealthBatch: vi.fn(),
      minimizeWindows: vi.fn(),
      moveToWorkspace: vi.fn(),
      moveToWorkspaceBatch: vi.fn(),
      moving: ref(false),
      probeProxy: vi.fn(),
      probeProxyBatch: vi.fn(),
      pushBellNotification: vi.fn(),
      requestBatchNavigate: vi.fn(),
      requestBulkEdit: vi.fn(),
      requestCliCommand: vi.fn(),
      requestCookies: vi.fn(),
      requestDelete: vi.fn(),
      requestEdit: vi.fn(),
      requestLaunchWithUrl: vi.fn(),
      requestSnapshot: vi.fn(),
      runWithToast: vi.fn(),
      setDefault: vi.fn(),
      targetWorkspacesFor: () => workspaces,
      tileSelected: vi.fn(),
      toggleRun: vi.fn(),
      unbind: vi.fn(),
      unbindBatch: vi.fn(),
    } as any;

    const poolProfile = {
      ...firstSampleBrowser,
      proxy: null,
      proxyId: 'px_pool_1',
      startupUrls: [],
    };
    const runningProfile = {
      ...secondSampleBrowser,
      startupUrls: [],
    };

    const rowGroups = createBrowserSingleActionGroups(poolProfile, executor, {
      surface: 'row',
    });
    const rowItems = rowGroups.flatMap((g) => g.items.filter((i) => !i.hidden));
    // Concise row menu for stopped profile: edit, cookies, duplicate, copy-specs, diagnostics>, delete
    expect(rowItems.map((i) => i.id)).toEqual([
      'edit',
      'cookies',
      'duplicate',
      'copy-specs',
      'diagnostics',
      'delete',
    ]);
    const runningRowItems = createBrowserSingleActionGroups(
      runningProfile,
      executor,
      { surface: 'row' },
    ).flatMap((g) => g.items.filter((i) => !i.hidden));
    expect(runningRowItems.map((i) => i.id)).toContain('focus-window');
    const runningDiags =
      runningRowItems.find((i) => i.id === 'diagnostics')?.children ?? [];
    expect(runningDiags.find((i) => i.id === 'snapshot')?.hidden).toBe(false);
    expect(runningDiags.find((i) => i.id === 'clear-storage')?.hidden).toBe(
      false,
    );
    const rowDiags =
      rowItems.find((i) => i.id === 'diagnostics')?.children ?? [];
    expect(rowDiags.find((i) => i.id === 'probe-proxy')?.hidden).toBe(false);
    expect(rowDiags.find((i) => i.id === 'unbind')).toBeDefined();
    expect(rowDiags.find((i) => i.id === 'copy-cli')).toBeUndefined();
    expect(rowDiags.find((i) => i.id === 'cli-command')?.hidden).toBeFalsy();
    rowDiags.find((i) => i.id === 'cli-command')?.onSelect?.();
    rowDiags.find((i) => i.id === 'stealth')?.onSelect?.();
    expect(executor.requestCliCommand).toHaveBeenCalledWith([poolProfile]);
    expect(executor.inspectStealth).toHaveBeenCalledWith(poolProfile);
    expect(rowItems.find((i) => i.id === 'delete')?.label).toBe(
      'browsers.action_move_trash',
    );

    const sheetGroups = createBrowserSingleActionGroups(poolProfile, executor, {
      surface: 'sheet',
    });
    const sheetItems = sheetGroups.flatMap((g) => g.items);
    expect(sheetItems.find((i) => i.id === 'edit')?.hidden).toBe(true);
    expect(sheetItems.find((i) => i.id === 'cookies')).toBeDefined();
    const sheetDiags =
      sheetItems.find((i) => i.id === 'diagnostics')?.children ?? [];
    expect(sheetDiags.find((i) => i.id === 'unbind')).toBeDefined();

    const ctxGroups = createBrowserSingleActionGroups(poolProfile, executor, {
      surface: 'context-menu',
    });
    expect(
      ctxGroups
        .flatMap((g) => g.items.filter((i) => !i.hidden))
        .map((i) => i.id),
    ).toEqual([
      'toggle-run',
      'live-check',
      'edit',
      'cookies',
      'duplicate',
      'copy-specs',
      'diagnostics',
      'delete',
    ]);

    // 1-row selection in bulk menu stays concise (copy-specs promoted to root level)
    const clearSel = vi.fn();
    const singleBulk = createBrowserBulkActionGroups(
      [poolProfile],
      executor,
      clearSel,
    ).flatMap((g) => g.items.filter((i) => !i.hidden));
    expect(singleBulk.map((i) => i.id)).toEqual([
      'launch',
      'live-check',
      'edit',
      'cookies',
      'bulk-edit',
      'duplicate',
      'copy-specs',
      'diagnostics',
      'export-csv',
      'delete',
    ]);

    // Multi-row selection hides single-only edit/cookies while keeping batchable tools
    const multiBulk = createBrowserBulkActionGroups(
      [poolProfile, runningProfile],
      executor,
      clearSel,
    ).flatMap((g) => g.items.filter((i) => !i.hidden));
    expect(multiBulk.map((i) => i.id)).toEqual([
      'launch',
      'stop',
      'live-check',
      'batch-navigate',
      'tile-selected',
      'minimize-windows',
      'bulk-edit',
      'duplicate',
      'copy-specs',
      'diagnostics',
      'export-csv',
      'delete',
    ]);

    multiBulk.find((i) => i.id === 'batch-navigate')?.onSelect?.();
    expect(executor.requestBatchNavigate).toHaveBeenCalledWith([
      poolProfile,
      runningProfile,
    ]);

    multiBulk.find((i) => i.id === 'tile-selected')?.onSelect?.();
    expect(executor.tileSelected).toHaveBeenCalledWith([
      poolProfile,
      runningProfile,
    ]);
    multiBulk.find((i) => i.id === 'minimize-windows')?.onSelect?.();
    expect(executor.minimizeWindows).toHaveBeenCalledWith([
      poolProfile,
      runningProfile,
    ]);

    multiBulk.find((i) => i.id === 'bulk-edit')?.onSelect?.();
    expect(executor.requestBulkEdit).toHaveBeenCalledWith(
      [poolProfile, runningProfile],
      { mode: 'full' },
      clearSel,
    );
  });

  it('renders offline CDP stealth audit score, BotD badge, checks, and emits recheck', async () => {
    const onRecheck = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h(StealthAuditDialog, {
          onRecheck,
          open: true,
          report: {
            botdDetected: false,
            botdKind: null,
            browserId: 'prf_audit_1',
            checks: [
              {
                actual: 'clean (human-like)',
                category: 'botd',
                detail: 'Evaluated 23 signals offline',
                expected: 'clean',
                id: 'botd_overall',
                label: 'FingerprintJS BotD Engine',
                status: 'pass',
              },
              {
                actual: 'Europe/London',
                category: 'fingerprint',
                detail: null,
                expected: 'Europe/Berlin',
                id: 'timezone_match',
                label: 'Timezone Spoofing',
                status: 'fail',
              },
            ],
            failed: 1,
            mode: 'ephemeral_headless',
            passed: 1,
            profileName: 'Audit Profile',
            score: 50,
            summary: {
              platform: 'Linux x86_64',
              timezone: 'Europe/London',
              webglRenderer: 'ANGLE (Google)',
            },
            warnings: 0,
          },
        }),
    });
    app.mount(host);
    await nextTick();

    const dialog = document.body.querySelector(
      '[data-testid="stealth-audit-dialog"]',
    );
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('50%');
    expect(dialog?.textContent).toContain('FingerprintJS BotD Engine');
    expect(dialog?.textContent).toContain('Timezone Spoofing');

    const recheckBtn = [...(dialog?.querySelectorAll('button') ?? [])].find(
      (btn) => btn.textContent?.includes('stealth_audit_recheck'),
    );
    expect(recheckBtn).toBeDefined();
    recheckBtn?.click();
    expect(onRecheck).toHaveBeenCalledWith('prf_audit_1');

    app.unmount();
    host.remove();
  });

  it('treats proxyId-bound profiles as proxied across helpers, stats, and batchLaunchSelected errors', async () => {
    const poolProxies = [
      {
        createdAt: '2026-01-01T00:00:00Z',
        displayUri: 'socks5://***@10.0.0.2:1080',
        hasPassword: true,
        host: '10.0.0.2',
        id: 'px_pool_1',
        isActive: true,
        name: 'SG Pool',
        port: 1080,
        protocol: 'socks5',
        status: 'active',
        tags: [],
        updatedAt: '2026-01-01T00:00:00Z',
        workspaceId: 'local-default',
      },
    ];
    const poolProfile = {
      ...firstSampleBrowser,
      proxy: null,
      proxyId: 'px_pool_1',
      startupUrls: [],
    };
    expect(isProfileProxied(poolProfile as any)).toBe(true);
    expect(resolveProfileProxyLabel(poolProfile as any, poolProxies)).toBe(
      'socks5://***@10.0.0.2:1080',
    );
    expect(extractProxyFacets(poolProfile as any, poolProxies)).toEqual([
      'proxied',
      'socks5',
    ]);

    const pinia = createPinia();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const host = document.createElement('div');
    const app = createApp({ render: () => h('div') });
    app.use(pinia);
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);

    mockFetch.mockImplementation(async (endpoint?: string) => {
      if (
        endpoint?.startsWith('/api/v1/browsers/') &&
        endpoint.endsWith('/session')
      ) {
        const err = new Error(
          'HTTP 409: PROXY_FAIL_CLOSED: Invalid proxy URI',
        ) as Error & {
          status?: number;
        };
        err.status = 409;
        throw err;
      }
      if (endpoint?.startsWith('/api/v1/browsers/settings')) {
        return { resources: { launchStaggerMs: 0 } };
      }
      if (endpoint?.startsWith('/api/v1/browsers')) {
        return [
          {
            ...secondSampleBrowser,
            id: 'prf_direct',
            isRunning: false,
            proxy: null,
          },
          poolProfile,
        ];
      }
      return [];
    });

    const store = useBrowsersStore(pinia);
    await store.fetchBrowsers();
    expect(store.stats).toEqual({
      direct: 1,
      proxied: 1,
      running: 0,
      total: 2,
    });

    const batchResult = await store.batchLaunchSelected([poolProfile as any]);
    expect(batchResult.started).toBe(0);
    expect(batchResult.total).toBe(1);
    const [firstReason = ''] = batchResult.skipReasons;
    expect(firstReason).toContain('PROXY_FAIL_CLOSED');
    expect(parseDriverFailureMessage(firstReason).code).toBe(
      'PROXY_FAIL_CLOSED',
    );

    app.unmount();
  });

  it('shows Test Proxy and Edit Profile CTAs on PROXY_FAIL_CLOSED single launch failure', async () => {
    const poolProfile = {
      ...firstSampleBrowser,
      id: 'prf_fail_closed',
      name: 'FailClosed Profile',
      proxy: null,
      proxyId: 'px_pool_1',
      startupUrls: [],
    };
    mockFetch.mockImplementation(async (endpoint?: string) => {
      if (endpoint === '/api/v1/browsers/prf_fail_closed/session') {
        throw new Error(
          'HTTP 409: PROXY_FAIL_CLOSED: Assigned proxy unavailable',
        );
      }
      if (endpoint?.startsWith('/api/v1/proxies')) {
        return [
          {
            createdAt: '2026-01-01T00:00:00Z',
            displayUri: 'socks5://10.0.0.2:1080',
            hasPassword: false,
            host: '10.0.0.2',
            id: 'px_pool_1',
            isActive: false,
            name: 'SG Pool',
            port: 1080,
            protocol: 'socks5',
          },
        ];
      }
      if (endpoint?.startsWith('/api/v1/drivers')) {
        return [];
      }
      if (endpoint?.startsWith('/api/v1/browsers')) {
        return [poolProfile];
      }
      return [];
    });

    const host = document.createElement('div');
    document.body.append(host);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const app = createApp({ render: () => h(BrowsersView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const dataCell = host.querySelector(
      'tr.vxe-body--row td',
    ) as HTMLElement | null;
    expect(dataCell).not.toBeNull();
    dataCell?.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 60,
      }),
    );
    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const runAction = document.body.querySelector(
      '[data-testid="vxe-context-action-toggle-run"]',
    ) as HTMLElement | null;
    expect(runAction).not.toBeNull();
    runAction?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 15));
    await nextTick();

    expect(
      host.querySelector('[data-testid="driver-launch-recovery-banner"]'),
    ).toBeNull();
    expect(mockNotifyPush).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: ['in-app', 'toast'],
        id: `browser-launch-failure-${poolProfile.id}`,
        link: '/browsers',
        query: { inspect: poolProfile.id, section: 'network' },
        severity: 'error',
        title: poolProfile.name,
      }),
    );

    app.unmount();
    host.remove();
  });

  it('renders full browser UI without blocking when gateway is unreachable', async () => {
    mockIsHealthy.value = false;
    mockIsInitialChecking.value = true;
    mockFetch.mockRejectedValue(new Error('Failed to fetch'));

    const host = document.createElement('div');
    document.body.append(host);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const app = createApp({ render: () => h(BrowsersView) });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(mockFetch).toHaveBeenCalled();
    expect(host.textContent).not.toContain('gateway_unreachable_title');
    expect(host.textContent).not.toContain('gateway_waiting_title');
    expect(host.textContent).toContain('browsers.empty_title');
    expect(host.querySelector('.operon-vxe-grid')).not.toBeNull();
    expect(host.querySelector('[data-testid="vxe-grid-empty"]')).not.toBeNull();
    expect(
      host.querySelector('[data-testid="vxe-grid-footer"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-testid="browsers-settings-btn"]'),
    ).not.toBeNull();

    app.unmount();
    host.remove();
  });

  it('hydrates independent table, footer, and proxy-cell skeletons without tab count badges or full-page blocking', async () => {
    vi.useFakeTimers();
    try {
      let resolveBrowsers: ((value: unknown) => void) | undefined;
      let resolveProxies: ((value: unknown) => void) | undefined;
      let resolveDrivers: ((value: unknown) => void) | undefined;

      mockFetch.mockImplementation((endpoint?: string) => {
        if (endpoint?.startsWith('/api/v1/proxies')) {
          return new Promise((resolve) => {
            resolveProxies = resolve;
          });
        }
        if (endpoint?.startsWith('/api/v1/drivers')) {
          return new Promise((resolve) => {
            resolveDrivers = resolve;
          });
        }
        if (
          endpoint === '/api/v1/browsers' ||
          endpoint?.startsWith('/api/v1/browsers?')
        ) {
          return new Promise((resolve) => {
            resolveBrowsers = resolve;
          });
        }
        return Promise.resolve({});
      });

      const host = document.createElement('div');
      document.body.append(host);
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const app = createApp({ render: () => h(BrowsersView) });
      setupOperonVxeTable(app);
      app.use(createPinia());
      app.use(VueQueryPlugin, { queryClient });
      app.mount(host);
      await nextTick();

      // Chrome renders immediately without tab count badges/skeletons; footer numeric skeleton replaces zeros
      expect(
        host.querySelector('[data-testid="tab-badge-skeleton-profiles"]'),
      ).toBeNull();
      expect(
        host.querySelector('[data-testid="tab-badge-skeleton-proxies"]'),
      ).toBeNull();
      expect(
        host.querySelector('[data-testid="tab-badge-skeleton-drivers"]'),
      ).toBeNull();
      expect(
        host.querySelector('[data-testid="metric-footer-running-skeleton"]'),
      ).not.toBeNull();
      expect(host.querySelector('[data-testid="vxe-grid-empty"]')).toBeNull();
      expect(host.querySelector('thead')).not.toBeNull();
      expect(
        host.querySelector('[data-testid="browsers-settings-btn"]'),
      ).not.toBeNull();

      // Past 120ms anti-flicker delay, only the table body renders column-aware skeleton
      vi.advanceTimersByTime(150);
      await nextTick();
      expect(
        host.querySelector('[data-testid="vxe-grid-skeleton"]'),
      ).not.toBeNull();

      // Browsers resolves before proxies: table renders rows, proxyId cell uses micro-skeleton
      resolveBrowsers?.([
        {
          ...sampleBrowsers[0],
          id: 'prf_pool_delay',
          name: 'Pool Wait Profile',
          proxy: null,
          proxyId: 'px_wait_1',
        },
      ]);
      for (let idx = 0; idx < 6; idx += 1) {
        await Promise.resolve();
      }
      await vi.advanceTimersByTimeAsync(220);
      await nextTick();

      expect(
        host.querySelector('[data-testid="proxy-cell-skeleton"]'),
      ).not.toBeNull();
      expect(host.textContent).not.toContain('px_wait_1');

      // Proxies and drivers resolve independently
      resolveProxies?.([
        {
          createdAt: '2026-01-01T00:00:00Z',
          displayUri: 'socks5://10.8.0.1:1080',
          hasPassword: false,
          host: '10.8.0.1',
          id: 'px_wait_1',
          isActive: true,
          name: 'US Node',
          port: 1080,
          protocol: 'socks5',
        },
      ]);
      resolveDrivers?.({ activeVersion: '148', releases: [], schemas: {} });
      for (let idx = 0; idx < 6; idx += 1) {
        await Promise.resolve();
      }
      await vi.advanceTimersByTimeAsync(10);
      await nextTick();

      expect(
        host.querySelector('[data-testid="proxy-cell-skeleton"]'),
      ).toBeNull();
      expect(host.textContent).toContain('socks5://10.8.0.1:1080');

      // Switching workspace automatically refetches proxies instead of keeping stale workspace rows
      mockFetch.mockImplementation(async (endpoint?: string) => {
        if (endpoint?.startsWith('/api/v1/proxies')) {
          return endpoint.includes('workspaceId=ws-b')
            ? [
                {
                  createdAt: '2026-01-01T00:00:00Z',
                  displayUri: 'socks5://10.9.0.2:1080',
                  hasPassword: false,
                  host: '10.9.0.2',
                  id: 'px_ws_b',
                  isActive: true,
                  name: 'WS-B Node',
                  port: 1080,
                  protocol: 'socks5',
                },
              ]
            : [];
        }
        if (
          endpoint === '/api/v1/browsers' ||
          endpoint?.startsWith('/api/v1/browsers?')
        ) {
          return [
            {
              ...sampleBrowsers[0],
              id: 'prf_ws_b',
              name: 'WS-B Profile',
              proxy: null,
              proxyId: 'px_ws_b',
              workspaceId: 'ws-b',
            },
          ];
        }
        return [];
      });
      mockWorkspaceState.activeId = 'ws-b';
      for (let idx = 0; idx < 6; idx += 1) {
        await Promise.resolve();
      }
      await vi.advanceTimersByTimeAsync(20);
      await nextTick();

      expect(host.textContent).toContain('socks5://10.9.0.2:1080');
      expect(host.textContent).not.toContain('socks5://10.8.0.1:1080');
      mockWorkspaceState.activeId = 'local-default';

      app.unmount();
      host.remove();
    } finally {
      vi.useRealTimers();
    }
  });

  it('preserves store.items reference on no-op SSE patches and supports Map proxy lookup', async () => {
    const pinia = createPinia();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const host = document.createElement('div');
    const app = createApp({ render: () => h('div') });
    app.use(pinia);
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);

    mockFetch.mockResolvedValue([sampleBrowsers[0], sampleBrowsers[1]]);
    const store = useBrowsersStore(pinia);
    await store.fetchBrowsers();

    const initialItemsRef = store.items;
    expect(store.stats).toEqual({
      direct: 1,
      proxied: 1,
      running: 1,
      total: 2,
    });

    store.patchRunningStateFromSse({ id: 'prf_1', type: 'browser_stopped' });
    expect(store.items).toBe(initialItemsRef);

    store.patchRunningStateFromSse({
      id: 'nonexistent',
      type: 'browser_running',
    });
    expect(store.items).toBe(initialItemsRef);

    store.patchRunningStateFromSse({ id: 'prf_1', type: 'browser_running' });
    expect(store.items).not.toBe(initialItemsRef);
    expect(store.stats.running).toBe(2);

    const proxyMap = buildPoolProxyMap([
      {
        createdAt: '2026-01-01T00:00:00Z',
        displayUri: 'socks5://10.0.0.5:1080',
        hasPassword: false,
        host: '10.0.0.5',
        id: 'px_fast',
        isActive: true,
        name: 'Fast Proxy',
        port: 1080,
        protocol: 'socks5',
        status: 'ok',
        tags: [],
        updatedAt: '2026-01-01T00:00:00Z',
        workspaceId: 'local-default',
      },
    ]);
    expect(
      resolveProfileProxyLabel({ proxy: null, proxyId: 'px_fast' }, proxyMap),
    ).toBe('socks5://10.0.0.5:1080');
    expect(
      createBrowsersGridOptions({
        data: [],
        density: 'compact',
        loading: false,
      }).virtualYConfig,
    ).toEqual({ enabled: true, gt: 20 });

    const toggleCols = createBrowserToggleColumns();
    expect(toggleCols.length).toBe(35);
    expect(toggleCols.map((c) => c.field)).toContain('sessionChecks');
    expect(toggleCols.map((c) => c.field)).toContain('seed');
    expect(toggleCols.map((c) => c.field)).toContain('startupUrls');
    expect(DEFAULT_BROWSER_COLUMN_VISIBILITY.seed).toBe(false);
    expect(DEFAULT_BROWSER_COLUMN_VISIBILITY.startupUrls).toBe(false);

    app.unmount();
  });

  it('pauses activity polling when document is hidden', async () => {
    vi.useFakeTimers();
    const originalVisibility = Object.getOwnPropertyDescriptor(
      document,
      'visibilityState',
    );
    try {
      let browserFetches = 0;
      mockFetch.mockImplementation(async (endpoint?: string) => {
        if (
          endpoint === '/api/v1/browsers' ||
          endpoint?.startsWith('/api/v1/browsers?')
        ) {
          browserFetches += 1;
          return [sampleBrowsers[1]];
        }
        if (endpoint?.startsWith('/api/v1/drivers')) {
          return { activeVersion: '148', releases: [], schemas: {} };
        }
        return [];
      });

      const host = document.createElement('div');
      document.body.append(host);
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const app = createApp({ render: () => h(BrowsersView) });
      setupOperonVxeTable(app);
      app.use(createPinia());
      app.use(VueQueryPlugin, { queryClient });
      app.mount(host);

      for (let idx = 0; idx < 6; idx += 1) {
        await Promise.resolve();
      }
      await vi.advanceTimersByTimeAsync(50);
      await nextTick();
      const fetchesAfterMount = browserFetches;

      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(20_000);
      expect(browserFetches).toBe(fetchesAfterMount);

      app.unmount();
      host.remove();
    } finally {
      if (originalVisibility) {
        Object.defineProperty(document, 'visibilityState', originalVisibility);
      } else {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          value: 'visible',
        });
      }
      vi.useRealTimers();
    }
  });
});

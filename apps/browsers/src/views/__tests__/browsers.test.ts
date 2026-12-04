import { createApp, h, nextTick, reactive, ref } from 'vue';

import { SecondarySidebarHost, setupOperonVxeTable } from '@operon/common-ui';
import { registerSecondarySidebarHost } from '@operon/kernel';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { formatActivityDisplay } from '../../components/browsers/columns';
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
      events: { navigate: vi.fn(), notify: vi.fn(), openLoginModal: vi.fn() },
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
    isOnline: false,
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
    isOnline: true,
    name: 'QA Running',
    proxy: null,
    source: 'local' as const,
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
    mockFetch.mockResolvedValue(sampleBrowsers);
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
        isOnline: false,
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
    profileLink?.click();
    await nextTick();
    await nextTick();

    const sheet = document.body.querySelector('[role="dialog"]');
    expect(sheet?.textContent).toContain('common.edit');
    expect(sheet?.innerHTML).toContain('px-5 py-4');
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
});

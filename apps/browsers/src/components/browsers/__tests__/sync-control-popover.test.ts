import { createApp, h, reactive, ref } from 'vue';

import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isCdpSessionReady } from '../../../api/browsers';
import SyncControlPopover from '../sync-control-popover.vue';

const mockFetchSyncStatus = vi.fn().mockResolvedValue({});
const mockStartSync = vi.fn();
const mockStopSync = vi.fn();
const mockPushNotification = vi.fn();

const mockSyncState = reactive({
  active: false,
  masterId: null as null | string,
  multiTabWarning: null as null | string,
  options: {
    mirrorKeyboard: true,
    mirrorMouse: true,
    mirrorNavigation: false,
    mirrorScroll: true,
  },
  slaveIds: [] as string[],
  startedAt: null as null | string,
  tabMode: 'single_tab',
});

const mockItems = ref([
  {
    createdAt: '2026-01-01T00:00:00Z',
    debuggingPort: 9222,
    extensions: [],
    groupName: 'default',
    id: 'prf_leader',
    isDefault: false,
    isRunning: true,
    name: 'Leader',
    startupFlags: [],
    tags: [],
    updatedAt: '2026-01-01T00:00:00Z',
    workspaceId: 'local-default',
    wsUrl: 'ws://127.0.0.1:9222/devtools/browser/1',
  },
  {
    createdAt: '2026-01-01T00:00:00Z',
    debuggingPort: 9223,
    extensions: [],
    groupName: 'default',
    id: 'prf_follower',
    isDefault: false,
    isRunning: true,
    name: 'Follower',
    startupFlags: [],
    tags: [],
    updatedAt: '2026-01-01T00:00:00Z',
    workspaceId: 'local-default',
    wsUrl: 'ws://127.0.0.1:9223/devtools/browser/2',
  },
]);

vi.mock('../../../locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('../../../composables/batch-runner', () => ({
  pushBrowserNotification: (...args: unknown[]) =>
    mockPushNotification(...args),
}));

vi.mock('../../../stores/browsers', () => ({
  useBrowsersStore: () => ({
    fetchSyncStatus: mockFetchSyncStatus,
    items: mockItems.value,
    startSync: mockStartSync,
    stopSync: mockStopSync,
    syncState: mockSyncState,
  }),
}));

vi.mock('@operon/kernel', () => ({
  useKernel: () => ({}),
}));

vi.mock('@operon/common-ui', () => ({
  useAsyncAction: () => ({
    execute: async (fn: () => Promise<unknown>) => {
      try {
        const data = await fn();
        return { data, ok: true };
      } catch (error) {
        return { error, ok: false };
      }
    },
    isLoading: ref(false),
  }),
}));

vi.mock('@operon-core/shadcn-ui', () => ({
  Badge: { template: '<span><slot /></span>' },
  Button: {
    emits: ['click'],
    props: ['disabled'],
    template:
      '<button type="button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
  Checkbox: { template: '<input type="checkbox" />' },
  Label: { template: '<label><slot /></label>' },
  Popover: {
    emits: ['update:open'],
    props: ['open'],
    template:
      '<div><slot /><button type="button" data-testid="mock-open-popover" @click="$emit(\'update:open\', true)" /></div>',
  },
  PopoverContent: { template: '<div><slot /></div>' },
  PopoverTrigger: { template: '<div><slot /></div>' },
  Select: { template: '<div><slot /></div>' },
  SelectContent: { template: '<div><slot /></div>' },
  SelectGroup: { template: '<div><slot /></div>' },
  SelectItem: { template: '<div><slot /></div>' },
  SelectTrigger: { template: '<div><slot /></div>' },
  SelectValue: { template: '<span />' },
  Spinner: { template: '<span>spinner</span>' },
  Switch: { template: '<input type="checkbox" />' },
}));

describe('syncControlPopover & isCdpSessionReady', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(mockSyncState, {
      active: false,
      masterId: null,
      multiTabWarning: null,
      options: {
        mirrorKeyboard: true,
        mirrorMouse: true,
        mirrorNavigation: false,
        mirrorScroll: true,
      },
      slaveIds: [],
      startedAt: null,
      tabMode: 'single_tab',
    });
  });

  it('defaults mirrorNavigation OFF, shows single-tab rule + multiTabWarning, and evaluates CDP readiness', async () => {
    expect(
      isCdpSessionReady({
        debuggingPort: 9222,
        isRunning: true,
        wsUrl: 'ws://127.0.0.1:9222/devtools/browser/1',
      }),
    ).toBe(true);
    expect(
      isCdpSessionReady({
        debuggingPort: 0,
        isRunning: true,
        wsUrl: 'zero-port',
      }),
    ).toBe(false);

    mockStartSync.mockResolvedValue({
      active: true,
      masterId: 'prf_leader',
      slaveIds: ['prf_follower'],
    });

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h(SyncControlPopover, {
          selectedIds: ['prf_leader', 'prf_follower'],
        }),
    });
    app.use(createPinia());
    app.mount(host);

    expect(host.textContent).toContain('browsers.sync_single_tab_rule');

    host
      .querySelector<HTMLButtonElement>('[data-testid="mock-open-popover"]')
      ?.click();

    await vi.waitFor(() => {
      expect(mockFetchSyncStatus).toHaveBeenCalledTimes(1);
    });

    const startBtn = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('browsers.sync_start_btn'),
    );
    expect(startBtn).toBeDefined();
    startBtn?.click();

    await vi.waitFor(() => {
      expect(mockStartSync).toHaveBeenCalledWith({
        masterId: 'prf_leader',
        options: {
          mirrorKeyboard: true,
          mirrorMouse: true,
          mirrorNavigation: false,
          mirrorScroll: true,
        },
        slaveIds: ['prf_follower'],
      });
    });

    Object.assign(mockSyncState, {
      active: true,
      masterId: 'prf_leader',
      multiTabWarning: 'Leader has 2 open tabs',
      slaveIds: ['prf_follower'],
    });

    await vi.waitFor(() => {
      expect(host.textContent).toContain('Leader has 2 open tabs');
    });

    app.unmount();
    host.remove();
  });
});

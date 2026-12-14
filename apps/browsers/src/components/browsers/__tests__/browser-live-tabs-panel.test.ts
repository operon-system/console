import { createApp, h, ref } from 'vue';

import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BrowserLiveTabsPanel from '../browser-live-tabs-panel.vue';

const mockListProfileTabs = vi.fn();
const mockOperateProfileTab = vi.fn();
const mockActivateProfileTab = vi.fn();
const mockCloseProfileTab = vi.fn();

vi.mock('../../../locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('../../../stores/browsers', () => ({
  useBrowsersStore: () => ({
    activateProfileTab: mockActivateProfileTab,
    closeProfileTab: mockCloseProfileTab,
    listProfileTabs: mockListProfileTabs,
    operateProfileTab: mockOperateProfileTab,
  }),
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
    props: ['disabled', 'ariaLabel', 'title'],
    template:
      '<button type="button" :disabled="disabled" :aria-label="ariaLabel" @click="$emit(\'click\')"><slot /></button>',
  },
  Collapsible: { template: '<div><slot /></div>' },
  CollapsibleContent: { template: '<div><slot /></div>' },
  CollapsibleTrigger: { template: '<div><slot /></div>' },
  Input: {
    emits: ['update:modelValue', 'keydown'],
    props: ['disabled', 'modelValue', 'placeholder'],
    template:
      '<input :disabled="disabled" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  Spinner: { template: '<span>spinner</span>' },
}));

describe('browserLiveTabsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads open tabs over CDP, navigates, activates, and disables closing last tab', async () => {
    mockListProfileTabs.mockResolvedValue({
      browserId: 'prf_tabs_1',
      tabs: [
        { id: 'tab_1', title: 'Home', url: 'https://example.com' },
        { id: 'tab_2', title: 'Docs', url: 'https://operon.local' },
      ],
    });
    mockActivateProfileTab.mockResolvedValue({ status: 'success' });
    mockCloseProfileTab.mockResolvedValue({ status: 'success' });

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h(BrowserLiveTabsPanel, {
          profile: {
            createdAt: '2026-01-01T00:00:00Z',
            debuggingPort: 9222,
            extensions: [],
            groupName: 'default',
            id: 'prf_tabs_1',
            isDefault: false,
            isRunning: true,
            name: 'Tabs Profile',
            startupFlags: [],
            tags: [],
            updatedAt: '2026-01-01T00:00:00Z',
            workspaceId: 'local-default',
            wsUrl: 'ws://127.0.0.1:9222/devtools/browser/1',
          } as any,
        }),
    });
    app.use(createPinia());
    app.mount(host);

    await vi.waitFor(() => {
      expect(host.textContent).toContain('https://example.com');
      expect(host.textContent).toContain('https://operon.local');
    });

    const activateBtns = host.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="browsers.live_tabs_activate"]',
    );
    expect(activateBtns.length).toBe(2);
    activateBtns[1]?.click();

    await vi.waitFor(() => {
      expect(mockActivateProfileTab).toHaveBeenCalledWith(
        'prf_tabs_1',
        'tab_2',
      );
      expect(mockListProfileTabs).toHaveBeenCalledTimes(2);
    });

    const closeBtns = host.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="browsers.live_tabs_close"]',
    );
    closeBtns[1]?.click();

    await vi.waitFor(() => {
      expect(mockCloseProfileTab).toHaveBeenCalledWith('prf_tabs_1', 'tab_2');
      expect(host.textContent).not.toContain('https://operon.local');
    });

    const remainingCloseBtn = host.querySelector<HTMLButtonElement>(
      'button[aria-label="browsers.live_tabs_close"]',
    );
    expect(remainingCloseBtn?.disabled).toBe(true);

    app.unmount();
    host.remove();
  });
});

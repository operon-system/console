import { createApp, h, nextTick, reactive } from 'vue';

import { setupOperonVxeTable } from '@operon/common-ui';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ActivityPanel from '../activity-panel.vue';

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
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      events: { navigate: vi.fn(), notify: vi.fn() },
      workspace: mockWorkspaceState,
    }),
  };
});

const sampleLogs = [
  {
    browserId: 'prf_1',
    browserName: 'Marketing Profile',
    createdAt: '2026-12-08 10:00:00',
    eventType: 'page_visit',
    id: 101,
    tabCount: 3,
    title: 'Example Home',
    url: 'https://example.com',
    workspaceId: 'local-default',
  },
  {
    browserId: 'prf_2',
    browserName: 'QA Profile',
    createdAt: '2026-12-08 09:50:00',
    detail: 'Stealth passed',
    eventType: 'stealth_check',
    id: 102,
    workspaceId: 'local-default',
  },
];

describe('activityPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockImplementation(
      async (endpoint?: string, init?: RequestInit) => {
        if (endpoint?.startsWith('/api/v1/browsers/activity/batch/delete')) {
          return { deleted: 1, success: true };
        }
        if (
          endpoint?.startsWith('/api/v1/browsers/activity') &&
          init?.method === 'DELETE'
        ) {
          return { deleted: 2, success: true };
        }
        if (endpoint?.startsWith('/api/v1/browsers/activity')) {
          return { items: [...sampleLogs], total: sampleLogs.length };
        }
        return [];
      },
    );
  });

  it('loads workspace activity logs, filters metrics, and supports row deletion', async () => {
    const openedProfiles: string[] = [];
    const host = document.createElement('div');
    document.body.append(host);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const app = createApp({
      render: () =>
        h(ActivityPanel, {
          onOpenProfile: (id: string) => openedProfiles.push(id),
        }),
    });
    setupOperonVxeTable(app);
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);

    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining(
        '/api/v1/browsers/activity?limit=500&workspaceId=local-default',
      ),
      expect.anything(),
    );
    expect(host.textContent).toContain('Marketing Profile');
    expect(host.textContent).toContain('Example Home');
    expect(host.textContent).toContain('QA Profile');

    const profileBtn = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Marketing Profile'),
    );
    profileBtn?.click();
    await nextTick();
    expect(openedProfiles).toEqual(['prf_1']);

    const deleteBtn = host.querySelector<HTMLButtonElement>(
      'button[aria-label="browsers.activity_panel_delete_row"]',
    );
    expect(deleteBtn).not.toBeNull();
    deleteBtn?.click();
    await Promise.resolve();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/browsers/activity/batch/delete',
      expect.objectContaining({
        body: JSON.stringify({ ids: [101] }),
        method: 'POST',
      }),
    );

    app.unmount();
    host.remove();
  });
});

import type { BrowserProfileRecord } from '../../../api/browsers';

import { createApp, h, nextTick, reactive, ref } from 'vue';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { $t } from '../../../locales';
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

async function flushUi(rounds = 6) {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('unified BrowserFormSheet (Create / Edit / Activity / Actions)', () => {
  let activityFetches = 0;
  let patchCount = 0;

  beforeEach(() => {
    resetFallbackQueryClient();
    vi.clearAllMocks();
    document.body.innerHTML = '';
    activityFetches = 0;
    patchCount = 0;
    mockFetch.mockImplementation(
      async (path: string, opts?: { method?: string }) => {
        if (path.includes('/activity')) {
          activityFetches += 1;
          return { items: [] };
        }
        if (path.includes('/proxies')) {
          return [
            {
              displayUri: 'socks5://10.0.0.1:1080',
              host: '10.0.0.1',
              id: 'px_pool_sg',
              name: 'Pool SG',
              protocol: 'socks5',
              status: 'alive',
            },
          ];
        }
        if (path.includes('/drivers')) {
          return { activeVersion: '148.0.7778.215', releases: [], schemas: {} };
        }
        if (path.includes('/presets')) return [];
        if (opts?.method === 'PATCH') {
          patchCount += 1;
          return {
            browser: {
              createdAt: '2026-12-01T00:00:00Z',
              extensions: ['ublock'],
              fingerprintConfig: { webrtcMode: 'proxy_shielded' },
              groupName: 'default',
              id: 'prf_111b',
              isDefault: false,
              isRunning: false,
              lastActivityAt: null,
              name: 'Profile 111b',
              proxy: null,
              proxyId: 'px_pool_sg',
              runtimeVersion: '148.0.7778.215',
              startupFlags: [],
              startupUrls: [],
              tags: ['vip'],
              updatedAt: '2026-12-02T00:00:00Z',
              workspaceId: 'local-default',
            },
            message: 'updated',
            success: true,
          };
        }
        if (path.endsWith('/api/v1/browsers') && opts?.method === 'POST') {
          return {
            browser: {
              createdAt: '2026-12-01T00:00:00Z',
              extensions: [],
              fingerprintConfig: {},
              groupName: 'default',
              id: 'prf_created',
              isDefault: false,
              isRunning: false,
              name: 'Created Inline',
              startupFlags: [],
              startupUrls: [],
              tags: [],
              updatedAt: '2026-12-01T00:00:00Z',
              workspaceId: 'local-default',
            },
            id: 'prf_created',
            message: 'created',
            success: true,
          };
        }
        return [];
      },
    );
  });

  it('opens existing profile directly in unified edit form with status dot, footer actions, and collapsible activity', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const open = ref(true);
    const savedSpy = vi.fn();
    const profile = ref<BrowserProfileRecord>({
      createdAt: '2026-12-01T00:00:00Z',
      extensions: ['ublock'],
      fingerprintConfig: {
        webrtcMode: 'proxy_shielded',
      },
      groupName: 'default',
      id: 'prf_111b',
      isDefault: false,
      isRunning: false,
      lastActivityAt: null,
      name: 'Profile 111b',
      proxy: null,
      proxyId: 'px_pool_sg',
      runtimeVersion: '148.0.7778.215',
      startupFlags: [],
      startupUrls: [],
      tags: ['vip'],
      updatedAt: '2026-12-02T00:00:00Z',
      workspaceId: 'local-default',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const app = createApp({
      render() {
        return h(BrowserFormSheet, {
          initialSection: 'fingerprint',
          onSaved: savedSpy,
          'onUpdate:open': (v: boolean) => {
            open.value = v;
          },
          open: open.value,
          target: profile.value,
        });
      },
    });
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);
    await flushUi(10);

    expect(
      document
        .querySelector('[data-testid="detail-status-dot"]')
        ?.getAttribute('title'),
    ).toBe($t('common.stopped'));
    expect(
      document.querySelector('[data-testid="profile-sheet-more-btn"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="profile-sheet-run-btn"]'),
    ).not.toBeNull();
    expect(
      document
        .querySelector('[data-testid="schema-section-toggle-sec-fingerprint"]')
        ?.getAttribute('aria-expanded'),
    ).toBe('true');
    expect(
      document.querySelector('[data-testid="section-collapse-activity"]'),
    ).not.toBeNull();
    expect(activityFetches).toBe(1);

    // Submit saves PATCH and closes cleanly
    document.body
      .querySelector<HTMLButtonElement>('form button[type="submit"]')
      ?.click();
    await vi.waitFor(() => {
      expect(patchCount).toBe(1);
      expect(savedSpy).toHaveBeenCalledTimes(1);
      expect(open.value).toBe(false);
    });

    // Session transition while reopened reloads activity logs automatically
    open.value = true;
    await flushUi(4);
    expect(activityFetches).toBe(2);
    profile.value = {
      ...profile.value,
      isRunning: true,
      lastActivityAt: '2026-12-09T03:00:00Z',
    };
    await flushUi(8);
    expect(activityFetches).toBe(3);

    app.unmount();
  });

  it('hides Activity section and profile actions in create mode and closes after submit', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const open = ref(true);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const app = createApp({
      render() {
        return h(BrowserFormSheet, {
          'onUpdate:open': (v: boolean) => {
            open.value = v;
          },
          open: open.value,
          target: null,
        });
      },
    });
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);
    await flushUi(10);

    expect(
      document.querySelector(
        '[data-testid="schema-section-toggle-sec-overview"]',
      ),
    ).not.toBeNull();
    expect(
      document.querySelector(
        '[data-testid="schema-section-toggle-sec-network"]',
      ),
    ).not.toBeNull();
    expect(
      document.querySelector(
        '[data-testid="schema-section-toggle-sec-fingerprint"]',
      ),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="section-collapse-activity"]'),
    ).toBeNull();
    expect(
      document.querySelector('[data-testid="profile-sheet-more-btn"]'),
    ).toBeNull();

    document.body
      .querySelector<HTMLButtonElement>('form button[type="submit"]')
      ?.click();
    await vi.waitFor(() => {
      expect(open.value).toBe(false);
    });

    app.unmount();
  });
});

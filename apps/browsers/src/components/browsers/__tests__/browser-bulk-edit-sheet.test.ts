// @vitest-environment happy-dom
import type { BrowserProfileRecord } from '../../../api/browsers';
import type { PoolProxyRecord } from '../../../api/proxies';

import { createApp, h, nextTick, reactive } from 'vue';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BrowserBulkEditSheet from '../browser-bulk-edit-sheet.vue';
import {
  buildBulkPatchPayload,
  BULK_KEEP_SENTINEL,
  createInitialBulkDraft,
  evaluateBulkEditWarnings,
  hasBulkChanges,
} from '../bulk-edit-schema';

const mockFetch = vi.fn();
const mockNotify = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: { gatewayPort: 8765, localGatewayFetch: mockFetch },
      events: { navigate: vi.fn(), notify: mockNotify },
      notifications: { push: mockNotify },
      workspace: reactive({
        activeId: 'local-default',
        activeName: 'Local',
        activeSlug: 'local',
        isLoading: false,
        items: [],
      }),
    }),
  };
});

function makeProfile(
  idx: number,
  overrides: Partial<BrowserProfileRecord> = {},
): BrowserProfileRecord {
  return {
    activeTitle: null,
    activeUrl: null,
    createdAt: '2026-01-01T00:00:00Z',
    debuggingPort: null,
    extensions: [],
    fingerprintConfig: { acceptLang: 'en-US,en;q=0.9', lang: 'en-US' },
    groupName: 'default',
    id: `prf_${idx}`,
    isDefault: idx === 0,
    isRunning: false,
    lastActivityAt: null,
    name: `Profile ${idx}`,
    pid: null,
    proxy: null,
    proxyId: null,
    runtimeVersion: null,
    startupFlags: [],
    startupUrls: [],
    tags: ['existing'],
    timezone: null,
    updatedAt: '2026-01-01T00:00:00Z',
    userAgent: null,
    workspaceId: 'local-default',
    wsUrl: null,
    ...overrides,
  };
}

const US_PROXY: PoolProxyRecord = {
  countryCode: 'US',
  createdAt: '2026-01-01T00:00:00Z',
  displayUri: 'socks5://10.0.0.1:1080',
  hasPassword: false,
  host: '10.0.0.1',
  id: 'px_us_1',
  isActive: true,
  latencyMs: 30,
  name: 'US Pool',
  port: 1080,
  protocol: 'socks5',
  status: 'alive',
  tags: [],
  updatedAt: '2026-01-01T00:00:00Z',
  workspaceId: 'local-default',
};

async function flushUi(rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('bulk-edit-schema pure registry and warning engine', () => {
  it('builds opt-in partial patches keeping untouched attributes intact and pairing acceptLang', () => {
    const untouched = createInitialBulkDraft();
    expect(hasBulkChanges(untouched)).toBe(false);

    const langOnly = {
      ...untouched,
      fp__lang: 'vi-VN',
    };
    expect(hasBulkChanges(langOnly)).toBe(true);
    expect(buildBulkPatchPayload(langOnly)).toEqual({
      patch: {
        fingerprintConfig: {
          acceptLang: 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
          lang: 'vi-VN',
        },
      },
      tagsMode: 'append',
    });

    const multiSafe = {
      ...untouched,
      groupName: 'vn-team',
      tagsMode: 'remove',
      tagsRaw: 'stale, legacy',
    };
    expect(buildBulkPatchPayload(multiSafe)).toEqual({
      patch: {
        groupName: 'vn-team',
        tags: ['stale', 'legacy'],
      },
      tagsMode: 'remove',
    });

    const clearTagsDraft = {
      ...untouched,
      tagsMode: 'replace',
      tagsRaw: '',
    };
    expect(hasBulkChanges(clearTagsDraft)).toBe(true);
    expect(buildBulkPatchPayload(clearTagsDraft)).toEqual({
      patch: {
        tags: [],
      },
      tagsMode: 'replace',
    });
    expect(
      evaluateBulkEditWarnings({
        draft: clearTagsDraft,
        proxies: [],
        targets: [makeProfile(1)],
      }).map((w) => w.code),
    ).toContain('clear_all_tags');

    const clearUrlsDraft = {
      ...untouched,
      startupUrlsMode: '__clear__',
      startupUrlsRaw: 'https://google.com',
    };
    expect(hasBulkChanges(clearUrlsDraft)).toBe(true);
    expect(buildBulkPatchPayload(clearUrlsDraft)).toEqual({
      patch: {
        startupUrls: [],
      },
      tagsMode: 'append',
    });
    expect(
      evaluateBulkEditWarnings({
        draft: clearUrlsDraft,
        proxies: [],
        targets: [makeProfile(1), makeProfile(2)],
      }).map((w) => w.code),
    ).toContain('clear_all_startup_urls');

    const replaceUrlsDraft = {
      ...untouched,
      startupUrlsRaw: 'https://x.com, https://github.com',
    };
    expect(hasBulkChanges(replaceUrlsDraft)).toBe(true);
    expect(buildBulkPatchPayload(replaceUrlsDraft)).toEqual({
      patch: {
        startupUrls: ['https://x.com', 'https://github.com'],
      },
      tagsMode: 'append',
    });
  });

  it('produces non-blocking warnings for running sessions, proxy-locale mismatches, direct timezones, and webrtc leak', () => {
    const targets = [
      makeProfile(1, { isRunning: true, proxyId: 'px_us_1' }),
      makeProfile(2, { isRunning: false, proxy: null }),
    ];

    const warnings = evaluateBulkEditWarnings({
      draft: {
        ...createInitialBulkDraft(),
        fp__lang: 'vi-VN',
        fp__webrtcMode: 'default',
        timezone: 'Asia/Ho_Chi_Minh',
      },
      proxies: [US_PROXY],
      targets,
    });

    const codes = warnings.map((w) => w.code);
    expect(codes).toContain('running_restart_required');
    expect(codes).toContain('proxy_locale_mismatch');
    expect(codes).toContain('direct_custom_timezone');
    expect(codes).toContain('webrtc_leak_risk');

    const safeOnlyWarnings = evaluateBulkEditWarnings({
      draft: {
        ...createInitialBulkDraft(),
        groupName: 'team-alpha',
        tagsRaw: 'tag1',
      },
      proxies: [US_PROXY],
      targets,
    });
    expect(safeOnlyWarnings).toEqual([]);

    // Workspace move marks form dirty without touching batch-patch payload and warns if any target is running
    const wsDraft = {
      ...createInitialBulkDraft(),
      workspaceId: 'ws-growth',
    };
    expect(hasBulkChanges(wsDraft)).toBe(true);
    expect(buildBulkPatchPayload(wsDraft).patch).toEqual({});
    const wsWarnings = evaluateBulkEditWarnings({
      draft: wsDraft,
      proxies: [],
      targets,
    });
    expect(wsWarnings.map((w) => w.code)).toContain(
      'move_workspace_running_skip',
    );
  });
});

describe('browserBulkEditSheet UI flows', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    document.body.innerHTML = '';

    mockFetch.mockImplementation(
      async (endpoint: string, init?: RequestInit) => {
        if (
          endpoint === '/api/v1/browsers/batch/patch' &&
          init?.method === 'POST'
        ) {
          const parsed = JSON.parse(String(init.body));
          return {
            errors: [],
            skipped: [],
            updated: parsed.ids.map((id: string) =>
              makeProfile(Number(id.replace('prf_', '')), {
                fingerprintConfig: parsed.patch.fingerprintConfig ?? {},
              }),
            ),
          };
        }
        if (endpoint.startsWith('/api/v1/proxies')) {
          return [US_PROXY];
        }
        return [];
      },
    );
  });

  it('focuses language controls when opened in language mode, surfaces running warning, and submits 20 profiles in one batchPatch call', async () => {
    const twentyProfiles = Array.from({ length: 20 }, (_, idx) =>
      makeProfile(idx + 1, { isRunning: idx < 2 }),
    );
    const applied = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(BrowserBulkEditSheet, {
          mode: 'language',
          onApplied: applied,
          open: true,
          presetValues: {
            fp__acceptLang: 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
            fp__lang: 'vi-VN',
          },
          targets: twentyProfiles,
          visibleFields: ['fp__lang', 'fp__acceptLang'],
        }),
    });
    app.mount(host);
    await flushUi();

    expect(
      document.querySelector('[data-testid="bulk-field-lang"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="bulk-field-group"]'),
    ).toBeNull();
    expect(
      document.querySelector(
        '[data-testid="bulk-warn-running_restart_required"]',
      ),
    ).not.toBeNull();

    const submitBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="bulk-edit-submit"]',
    );
    expect(submitBtn).not.toBeNull();
    expect(submitBtn?.disabled).toBe(false);
    submitBtn?.click();
    await vi.waitFor(() => {
      expect(applied).toHaveBeenCalledWith(20, 0);
    });

    const patchCalls = mockFetch.mock.calls.filter(
      ([ep, init]) =>
        ep === '/api/v1/browsers/batch/patch' && init?.method === 'POST',
    );
    expect(patchCalls).toHaveLength(1);
    const body = JSON.parse(String(patchCalls[0]?.[1]?.body));
    expect(body.ids).toHaveLength(20);
    expect(body.patch).toEqual({
      fingerprintConfig: {
        acceptLang: 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        lang: 'vi-VN',
      },
    });

    app.unmount();
    host.remove();
  });

  it('disables submit until at least one safe or locale field changes in full mode', async () => {
    const profiles = [makeProfile(1), makeProfile(2)];
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(BrowserBulkEditSheet, {
          mode: 'full',
          open: true,
          presetValues: {
            fp__lang: BULK_KEEP_SENTINEL,
          },
          targets: profiles,
        }),
    });
    app.mount(host);
    await flushUi();

    expect(
      document.querySelector('[data-testid="bulk-field-group"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="bulk-field-lang"]'),
    ).not.toBeNull();

    // Both safe and locale cards use Shadcn toggleable accordion sections independently
    const safeToggle = document.querySelector<HTMLButtonElement>(
      '[data-testid="schema-section-toggle-sec-bulk-safe"]',
    );
    const localeToggle = document.querySelector<HTMLButtonElement>(
      '[data-testid="schema-section-toggle-sec-bulk-locale"]',
    );
    expect(safeToggle?.getAttribute('aria-expanded')).toBe('true');
    expect(localeToggle?.getAttribute('aria-expanded')).toBe('true');
    safeToggle?.click();
    await flushUi();
    expect(safeToggle?.getAttribute('aria-expanded')).toBe('false');
    expect(localeToggle?.getAttribute('aria-expanded')).toBe('true');

    const submitBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="bulk-edit-submit"]',
    );
    expect(submitBtn?.disabled).toBe(true);

    app.unmount();
    host.remove();
  });
});

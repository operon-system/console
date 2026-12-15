import { createApp, h, nextTick, reactive, ref } from 'vue';

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetFallbackQueryClient } from '../../../stores/query-client';
import BatchCreateDialog from '../batch-create-dialog.vue';
import {
  buildBatchCreatePayload,
  buildBatchInitialValues,
  formatBatchNamePreview,
  parseProxyLines,
} from '../batch-create-payload';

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

async function flushAsync() {
  await nextTick();
  await new Promise((r) => setTimeout(r, 30));
  await nextTick();
}

describe('batch-create-payload helpers', () => {
  it('validates proxy URI lines and reports line numbers for invalid entries', () => {
    const parsed = parseProxyLines(
      [
        'socks5://user:pass@1.2.3.4:1080',
        '',
        '1.2.3.4:8080',
        'socks5h://proxy.internal:1080',
        'socks4://bad.proxy:9999',
      ].join('\n'),
    );
    expect(parsed.valid).toEqual([
      'socks5://user:pass@1.2.3.4:1080',
      'socks5h://proxy.internal:1080',
    ]);
    expect(parsed.invalid).toEqual([
      { line: 3, value: '1.2.3.4:8080' },
      { line: 5, value: 'socks4://bad.proxy:9999' },
    ]);
  });

  it('formats live batch name previews for single and multiple profiles', () => {
    expect(formatBatchNamePreview('', 'Profile', 1)).toBe('Profile ••••-1');
    expect(formatBatchNamePreview('TikTok', 'Profile', 25)).toBe(
      'TikTok ••••-1 → TikTok ••••-25',
    );
  });

  it('drops explicit timezone on direct route while preserving lang, extensions, and launch toggle', () => {
    const direct = buildBatchCreatePayload({
      ...buildBatchInitialValues(),
      extensionsRaw: 'ext_1, ext_2',
      lang: 'vi-VN',
      launchAfterCreate: true,
      proxyMode: 'direct',
      timezone: 'America/New_York',
    });
    expect(direct.launchAfterCreate).toBe(true);
    expect(direct.input.extensions).toEqual(['ext_1', 'ext_2']);
    expect(direct.input.lang).toBe('vi-VN');
    expect(direct.input.timezone).toBeUndefined();

    const proxied = buildBatchCreatePayload({
      ...buildBatchInitialValues(),
      lang: 'ja-JP',
      proxiesRaw: 'http://127.0.0.1:8080',
      proxyMode: 'list',
      timezone: 'Asia/Tokyo',
    });
    expect(proxied.input.timezone).toBe('Asia/Tokyo');
    expect(proxied.input.proxies).toEqual(['http://127.0.0.1:8080']);
  });
});

describe('batchCreateDialog SchemaSheet UX', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetFallbackQueryClient();
    vi.clearAllMocks();
    mockFetch.mockImplementation(async (path: string) => {
      if (path.includes('/drivers')) {
        return { activeVersion: '148.0.7778.215', releases: [], schemas: {} };
      }
      return [];
    });
  });

  it('supports quick count selection, rejects malformed pasted proxies inline, and shows ratio banner', async () => {
    const open = ref(true);
    const host = document.createElement('div');
    document.body.append(host);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const app = createApp({
      render: () =>
        h(BatchCreateDialog, {
          'onUpdate:open': (v: boolean) => {
            open.value = v;
          },
          open: open.value,
          presets: [],
        }),
    });
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);
    await flushAsync();

    // Quick-select 25 profiles
    const quick25 = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="batch-count-quick-25"]',
    );
    expect(quick25).not.toBeNull();
    quick25?.click();
    await nextTick();
    expect(
      document.body.querySelector<HTMLInputElement>('#batch-count')?.value,
    ).toBe('25');

    // Switch to paste-list proxy mode
    document.body
      .querySelector<HTMLButtonElement>('[data-testid="batch-proxy-mode-list"]')
      ?.click();
    await nextTick();

    const proxyArea =
      document.body.querySelector<HTMLTextAreaElement>('#batch-proxy-list');
    expect(proxyArea).not.toBeNull();
    if (proxyArea) {
      proxyArea.value = 'invalid-proxy-line';
      proxyArea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="browsers-batch-submit"]')
      ?.click();
    await flushAsync();

    // Validation blocks submit cleanly without calling backend
    expect(
      mockFetch.mock.calls.some(
        ([p]) => String(p) === '/api/v1/browsers/batch',
      ),
    ).toBe(false);
    expect(open.value).toBe(true);

    // Fix proxy URI and confirm ratio alert appears
    if (proxyArea) {
      proxyArea.value = 'socks5://1.2.3.4:1080\nhttp://5.6.7.8:8080';
      proxyArea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="batch-proxy-ratio-alert"]'),
    ).not.toBeNull();

    app.unmount();
    host.remove();
  });

  it('keeps sheet open and preserves form inputs when backend rejects batch create', async () => {
    mockFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/api/v1/browsers/batch' && init?.method === 'POST') {
        throw new Error('Proxy validation failed on backend');
      }
      if (path.includes('/drivers')) {
        return { activeVersion: '148.0.7778.215', releases: [], schemas: {} };
      }
      return [];
    });

    const open = ref(true);
    const host = document.createElement('div');
    document.body.append(host);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const app = createApp({
      render: () =>
        h(BatchCreateDialog, {
          'onUpdate:open': (v: boolean) => {
            open.value = v;
          },
          open: open.value,
          presets: [],
        }),
    });
    app.use(createPinia());
    app.use(VueQueryPlugin, { queryClient });
    app.mount(host);
    await flushAsync();

    const prefixInput =
      document.body.querySelector<HTMLInputElement>('#batch-prefix');
    expect(prefixInput).not.toBeNull();
    if (prefixInput) {
      prefixInput.value = 'KeepMe';
      prefixInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await nextTick();

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="browsers-batch-submit"]')
      ?.click();
    await flushAsync();

    expect(open.value).toBe(true);
    expect(
      document.body.querySelector<HTMLInputElement>('#batch-prefix')?.value,
    ).toBe('KeepMe');
    expect(document.body.textContent).toContain(
      'Proxy validation failed on backend',
    );

    app.unmount();
    host.remove();
  });
});

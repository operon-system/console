// @vitest-environment happy-dom
import { createApp, h, nextTick, reactive, ref } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import BrowserSettingsSheet from '../browser-settings-sheet.vue';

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
  };
});

async function flushUi(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

describe('browserSettingsSheet', () => {
  const sampleSettings = {
    browser: {
      default_profile_id: 'prf_main',
      default_profiles: { 'local-default': 'prf_main' },
      default_type: 'chromium',
      default_user_agent: 'CustomUA/1.0',
      executable_path: '/opt/chromium',
      headless: true,
    },
    grid: {
      behavior: {
        auto_recycle_slots: true,
        enforce_cdp_bounds: false,
        scale_factor: 1.25,
      },
      display: {
        margin: 12,
        monitor_index: 1,
        offset_x: 10,
        offset_y: 20,
        screen_height: 1440,
        screen_width: 2560,
      },
      enabled: true,
      matrix: {
        columns: 4,
        rows: 3,
      },
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockImplementation(
      async (endpoint: string, init?: RequestInit) => {
        if (endpoint === '/api/v1/browsers/settings' && !init?.method) {
          return sampleSettings;
        }
        if (
          endpoint === '/api/v1/browsers/settings' &&
          init?.method === 'GET'
        ) {
          return sampleSettings;
        }
        if (
          endpoint === '/api/v1/browsers/settings' &&
          init?.method === 'PUT'
        ) {
          return JSON.parse(String(init.body));
        }
        return {};
      },
    );
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('loads settings on open and submits full BrowsersSettings via PUT /api/v1/browsers/settings', async () => {
    const open = ref(true);
    const savedSpy = vi.fn();

    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render() {
        return h(BrowserSettingsSheet, {
          'onUpdate:open': (val: boolean) => {
            open.value = val;
          },
          onSaved: savedSpy,
          open: open.value,
        });
      },
    });
    app.mount(host);
    await flushUi();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/browsers/settings',
      expect.objectContaining({ method: 'GET' }),
    );

    const colsInput = document.querySelector(
      '[data-testid="browser-settings-columns"]',
    ) as HTMLInputElement;
    expect(colsInput.value).toBe('4');

    colsInput.value = '5';
    colsInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushUi();

    const uaInput = document.querySelector(
      '#bs-default-ua',
    ) as HTMLInputElement;
    uaInput.value = '';
    uaInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushUi();

    const form = document.querySelector(
      '#browser-settings-form',
    ) as HTMLFormElement;
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await flushUi();

    const putCall = mockFetch.mock.calls.find(
      (call) =>
        call[0] === '/api/v1/browsers/settings' && call[1]?.method === 'PUT',
    );
    expect(putCall).toBeDefined();
    const sent = JSON.parse(String(putCall?.[1]?.body));
    expect(sent.grid.matrix.columns).toBe(5);
    expect(sent.browser.default_profile_id).toBe('prf_main');
    expect(sent.browser.default_profiles).toEqual({
      'local-default': 'prf_main',
    });
    expect(sent.browser.default_user_agent).toBeNull();
    expect(savedSpy).toHaveBeenCalledTimes(1);
    expect(open.value).toBe(false);

    app.unmount();
  });
});

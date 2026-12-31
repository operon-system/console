import { createApp, h, nextTick } from 'vue';

import {
  clearStoredWebGatewayToken,
  resetGatewayNodeRegistry,
  setGatewayAuthRequired,
  upsertGatewayNode,
} from '@operon/kernel';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GatewayNodesDialog from '../components/GatewayNodesDialog.vue';
import { setupStandaloneI18n } from '../locales';
import { useBrowserNotificationStore } from '../stores/notification';

describe('gateway nodes UI and dialog behavior', () => {
  beforeEach(() => {
    resetGatewayNodeRegistry();
    clearStoredWebGatewayToken();
    setGatewayAuthRequired(false);
    localStorage.clear();
    setActivePinia(createPinia());
    vi.restoreAllMocks();
  });

  afterEach(() => {
    resetGatewayNodeRegistry();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('opens gateway dialog to the requested tab in notification store', () => {
    const store = useBrowserNotificationStore();
    store.openGatewayDialog('nodes');
    expect(store.gatewayDialogOpen).toBe(true);
    expect(store.gatewayDialogTab).toBe('nodes');
    store.openGatewayDialog('setup');
    expect(store.gatewayDialogTab).toBe('setup');
  });

  it('renders enrolled nodes and validates remote http URLs before testing', async () => {
    upsertGatewayNode({
      baseUrl: 'https://pc.ts.net',
      name: 'PC Office',
      rememberToken: true,
      token: 'opn_tok_pc',
    });

    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(GatewayNodesDialog, {
          authRequired: false,
          bannerLabels: {},
          installCommand: 'irm https://example.com/install.ps1 | iex',
          isChecking: false,
          isSafari: false,
          isWindows: true,
          open: true,
          releasesUrl:
            'https://github.com/operon-system/operon/releases/latest',
          status: 'unreachable',
          tab: 'nodes',
        }),
    });

    const pinia = createPinia();
    app.use(pinia);
    await setupStandaloneI18n(app);
    app.mount(host);
    await nextTick();
    await nextTick();

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).toContain('Local');
    expect(bodyText).toContain('PC Office');
    expect(bodyText).toContain('https://pc.ts.net');

    const addBtn = document.body.querySelector(
      '[data-testid="gateway-node-add-btn"]',
    ) as HTMLButtonElement | null;
    expect(addBtn).not.toBeNull();
    addBtn?.click();
    await nextTick();

    const nameInput = document.body.querySelector(
      '#gw-node-name',
    ) as HTMLInputElement | null;
    const urlInput = document.body.querySelector(
      '#gw-node-url',
    ) as HTMLInputElement | null;
    if (!nameInput || !urlInput) {
      throw new Error('Expected node form inputs to render');
    }

    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    nameInput.value = 'LAN Box';
    nameInput.dispatchEvent(new Event('input'));
    urlInput.value = 'http://192.168.1.50:8765';
    urlInput.dispatchEvent(new Event('input'));
    await nextTick();

    const testBtn = document.body.querySelector(
      '[data-testid="gateway-node-test-btn"]',
    ) as HTMLButtonElement | null;
    testBtn?.click();
    await nextTick();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Remote http:// URLs');

    app.unmount();
  });

  it('shows numbered actionable fixes when running Diagnose / Fix on 401 or offline gateway', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ error: 'unauthorized' }, { status: 401 }),
      )
      .mockRejectedValueOnce(new Error('Failed to fetch'));
    vi.stubGlobal('fetch', fetchSpy);

    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(GatewayNodesDialog, {
          authRequired: true,
          bannerLabels: {},
          installCommand: 'irm https://example.com/install.ps1 | iex',
          isChecking: false,
          isSafari: false,
          isWindows: true,
          open: true,
          releasesUrl:
            'https://github.com/operon-system/operon/releases/latest',
          status: 'unreachable',
          tab: 'setup',
        }),
    });

    app.use(createPinia());
    await setupStandaloneI18n(app);
    app.mount(host);
    await nextTick();
    await nextTick();

    const diagBtn = document.body.querySelector(
      '[data-testid="gateway-diagnose-btn"]',
    ) as HTMLButtonElement | null;
    if (!diagBtn) throw new Error('Expected diagnose button');

    diagBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();
    expect(document.body.textContent).toContain('HTTP 401');
    expect(document.body.textContent).toContain('opn setup');

    diagBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();
    expect(document.body.textContent).toContain('opn gateway start -d');
    expect(document.body.textContent).toContain('opn doctor');

    app.unmount();
  });
});

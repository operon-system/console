import type { KernelContext } from '../index';

import { createApp, defineComponent, h } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  clearStoredWebGatewayToken,
  consumeHashGatewayToken,
  createMockKernel,
  gatewayAuthRequired,
  isLoopbackHost,
  KERNEL_INJECTION_KEY,
  readWebStoredGatewayToken,
  resetFallbackKernel,
  useKernel,
  useKernelApi,
  useKernelEvents,
  useKernelNotifications,
} from '../index';

function runInComponent<T>(setupFn: () => T, provideKernel?: KernelContext): T {
  let captured!: T;
  const container = document.createElement('div');
  const app = createApp(
    defineComponent({
      setup() {
        captured = setupFn();
        return () => h('div');
      },
    }),
  );
  if (provideKernel !== undefined) {
    app.provide(KERNEL_INJECTION_KEY, provideKernel);
  }
  app.mount(container);
  app.unmount();
  return captured;
}

describe('kernel capability hooks and web token store', () => {
  afterEach(() => {
    resetFallbackKernel();
    clearStoredWebGatewayToken();
    gatewayAuthRequired.value = false;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reuses a singleton fallback kernel when no host provider is mounted', () => {
    const first = runInComponent(() => useKernel());
    const second = runInComponent(() => useKernel());
    expect(first).toBe(second);
  });

  it('returns segregated capability slices from the provided host kernel', () => {
    const mock = createMockKernel(undefined, {
      skipInitialWorkspaceRefresh: true,
    });
    const result = runInComponent(
      () => ({
        api: useKernelApi(),
        events: useKernelEvents(),
        notifications: useKernelNotifications(),
      }),
      mock,
    );
    expect(result.api).toBe(mock.api);
    expect(result.events).toBe(mock.events);
    expect(result.notifications).toBe(mock.notifications);
  });

  it('skips /__operon/gateway-token fetch on remote origins and invokes onUnauthorized on 401', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        hash: '',
        hostname: 'browser.tuquet.com',
        pathname: '/',
        search: '',
      },
    });
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        Response.json({ error: 'unauthorized' }, { status: 401 }),
      );
    vi.stubGlobal('fetch', fetchSpy);
    const onUnauthorized = vi.fn();

    try {
      expect(isLoopbackHost()).toBe(false);
      const kernel = createMockKernel(undefined, {
        onUnauthorized,
        skipInitialWorkspaceRefresh: true,
      });
      await expect(
        kernel.api.localGatewayFetch('/api/v1/system/info'),
      ).rejects.toThrow('unauthorized');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(String(fetchSpy.mock.calls[0]?.[0])).toBe(
        'http://127.0.0.1:8765/api/v1/system/info',
      );
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  it('consumes #gatewayToken from URL hash and strips it from address bar', () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    window.location.hash = '#gatewayToken=opn_tok_demo123&panel=profiles';

    const extracted = consumeHashGatewayToken();
    expect(extracted).toBe('opn_tok_demo123');
    expect(readWebStoredGatewayToken()).toBe('opn_tok_demo123');
    expect(replaceSpy).toHaveBeenCalled();
    expect(window.location.hash).not.toContain('gatewayToken');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearGatewayToken,
  clearStoredWebGatewayToken,
  gatewayAuthRequired,
  getGatewayToken,
  refreshGatewayToken,
  setGatewayAuthRequired,
  setWebGatewayToken,
} from '../gateway-token';
import { localGatewayFetch } from '../local-gateway-fetch';

vi.mock('#/utils/error-handler', () => ({
  captureError: vi.fn(),
}));

describe('web gateway token pairing & localGatewayFetch 401 handling', () => {
  beforeEach(() => {
    clearStoredWebGatewayToken();
    clearGatewayToken();
    setGatewayAuthRequired(false);
    window.history.replaceState(null, '', '/actions/runs');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearStoredWebGatewayToken();
    clearGatewayToken();
    setGatewayAuthRequired(false);
    window.history.replaceState(null, '', '/');
  });

  it('extracts #gatewayToken= from URL hash, stores in sessionStorage, and strips it from URL', async () => {
    window.history.replaceState(
      { k: 1 },
      '',
      '/actions/runs?tab=recent#foo=1&gatewayToken=hash-secret-123',
    );

    const token = await getGatewayToken();
    expect(token).toBe('hash-secret-123');
    expect(window.sessionStorage.getItem('operon:gateway-token')).toBe(
      'hash-secret-123',
    );
    expect(window.location.hash).toBe('#foo=1');
    expect(window.location.pathname).toBe('/actions/runs');
    expect(window.location.search).toBe('?tab=recent');
  });

  it('reads stored web token from sessionStorage across cache clears', async () => {
    setWebGatewayToken('  paired-web-token  ');
    clearGatewayToken();

    await expect(getGatewayToken()).resolves.toBe('paired-web-token');

    clearStoredWebGatewayToken();
    await expect(getGatewayToken()).resolves.toBeUndefined();
  });

  it('clears stale stored token and raises gatewayAuthRequired on HTTP 401, then resets on 200', async () => {
    setWebGatewayToken('stale-web-token');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { error: 'Unauthorized: valid local gateway token required' },
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(Response.json({ ok: true }, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(localGatewayFetch('/api/v1/workflows')).rejects.toMatchObject({
      status: 401,
    });
    expect(gatewayAuthRequired.value).toBe(true);
    expect(window.sessionStorage.getItem('operon:gateway-token')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    setWebGatewayToken('fresh-web-token');
    expect(gatewayAuthRequired.value).toBe(false);

    await expect(localGatewayFetch('/api/v1/workflows')).resolves.toEqual({
      ok: true,
    });
    expect(gatewayAuthRequired.value).toBe(false);
  });

  it('deduplicates concurrent refreshGatewayToken calls into one in-flight read', async () => {
    window.history.replaceState(null, '', '/actions/runs');
    let readCount = 0;
    const tauriInvoke = vi.fn(async () => {
      readCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return 'tauri-shared-token';
    });
    (window as any).__TAURI_INTERNALS__ = { invoke: tauriInvoke };

    try {
      const [t1, t2, t3] = await Promise.all([
        refreshGatewayToken(),
        refreshGatewayToken(),
        refreshGatewayToken(),
      ]);
      expect(t1).toBe('tauri-shared-token');
      expect(t2).toBe('tauri-shared-token');
      expect(t3).toBe('tauri-shared-token');
      expect(readCount).toBe(1);
    } finally {
      delete (window as any).__TAURI_INTERNALS__;
    }
  });
});

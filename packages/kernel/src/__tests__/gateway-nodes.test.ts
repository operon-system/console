import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  clearGatewayNodeToken,
  consumeHashGatewayEnrollment,
  createMockKernel,
  DEFAULT_LOCAL_BASE_URL,
  DEFAULT_LOCAL_NODE_ID,
  exportGatewayNodesJson,
  getActiveGatewayBaseUrl,
  getActiveGatewayNode,
  getGatewayNodeToken,
  importGatewayNodesJson,
  isGatewayNodeTokenRemembered,
  listGatewayNodes,
  normalizeGatewayBaseUrl,
  readWebStoredGatewayToken,
  removeGatewayNode,
  resetGatewayNodeRegistry,
  resolveActiveGatewayToken,
  setActiveGatewayNode,
  upsertGatewayNode,
} from '../index';

describe('gateway-nodes registry and enrollment', () => {
  afterEach(() => {
    resetGatewayNodeRegistry();
    window.location.hash = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('validates and normalizes origin URLs strictly', () => {
    expect(normalizeGatewayBaseUrl('https://pc.ts.net/')).toEqual({
      baseUrl: 'https://pc.ts.net',
      isLoopback: false,
      ok: true,
    });
    expect(normalizeGatewayBaseUrl('http://127.0.0.1:8766')).toEqual({
      baseUrl: 'http://127.0.0.1:8766',
      isLoopback: true,
      ok: true,
    });

    expect(normalizeGatewayBaseUrl('http://192.168.1.10:8765').ok).toBe(false);
    expect(
      normalizeGatewayBaseUrl('http://192.168.1.10:8765', {
        allowInsecureHttp: true,
      }),
    ).toEqual({
      baseUrl: 'http://192.168.1.10:8765',
      isLoopback: false,
      ok: true,
    });

    expect(normalizeGatewayBaseUrl('https://user:pass@pc.ts.net').ok).toBe(
      false,
    );
    expect(normalizeGatewayBaseUrl('https://pc.ts.net/api').ok).toBe(false);
    expect(normalizeGatewayBaseUrl('https://pc.ts.net?foo=1').ok).toBe(false);
    expect(normalizeGatewayBaseUrl('ftp://pc.ts.net').ok).toBe(false);
  });

  it('manages node CRUD, fallback to local-default, and safe JSON export/import', () => {
    expect(listGatewayNodes()).toHaveLength(1);
    expect(getActiveGatewayNode().id).toBe(DEFAULT_LOCAL_NODE_ID);
    expect(removeGatewayNode(DEFAULT_LOCAL_NODE_ID)).toBe(false);

    const pc = upsertGatewayNode({
      baseUrl: 'https://pc.ts.net/',
      name: 'PC Office',
      rememberToken: true,
      token: 'opn_tok_pc_secret',
    });
    expect(pc.baseUrl).toBe('https://pc.ts.net');
    expect(isGatewayNodeTokenRemembered(pc.id)).toBe(true);
    expect(getGatewayNodeToken(pc.id)).toBe('opn_tok_pc_secret');

    setActiveGatewayNode(pc.id);
    expect(getActiveGatewayBaseUrl()).toBe('https://pc.ts.net');
    expect(resolveActiveGatewayToken()).toBe('opn_tok_pc_secret');

    // Default export strips tokens.
    const safeExport = exportGatewayNodesJson();
    expect(safeExport).toContain('https://pc.ts.net');
    expect(safeExport).not.toContain('opn_tok_pc_secret');

    // Explicit includeTokens export preserves them.
    const fullExport = exportGatewayNodesJson({ includeTokens: true });
    expect(fullExport).toContain('opn_tok_pc_secret');

    clearGatewayNodeToken(pc.id);
    expect(getGatewayNodeToken(pc.id)).toBeUndefined();

    // Importing safe JSON updates metadata without error and skips insecure HTTP.
    const result = importGatewayNodesJson(
      JSON.stringify({
        nodes: [
          { baseUrl: 'https://mac.ts.net', name: 'MacBook' },
          { baseUrl: 'http://10.0.0.5:8765', name: 'Insecure LAN' },
        ],
      }),
    );
    expect(result).toEqual({ added: 1, skipped: 1, updated: 0 });
    expect(listGatewayNodes()).toHaveLength(3);

    removeGatewayNode(pc.id);
    expect(getActiveGatewayNode().id).toBe(DEFAULT_LOCAL_NODE_ID);
    expect(getActiveGatewayBaseUrl()).toBe(DEFAULT_LOCAL_BASE_URL);
  });

  it('keeps token-only hash handoff in sessionStorage for local-default', () => {
    window.location.hash = '#gatewayToken=opn_tok_local&tab=profiles';
    const result = consumeHashGatewayEnrollment();
    expect(result?.usedLocalDefault).toBe(true);
    expect(readWebStoredGatewayToken()).toBe('opn_tok_local');
    expect(window.location.hash).toBe('#tab=profiles');
  });

  it('enrolls remote node from #hash and always strips secrets even on invalid URL', () => {
    window.location.hash =
      '#nodeName=PC%20Home&gatewayUrl=https%3A%2F%2Fpc-home.ts.net&gatewayToken=opn_tok_remote';
    const enrolled = consumeHashGatewayEnrollment();
    expect(enrolled?.usedLocalDefault).toBe(false);
    expect(enrolled?.node.name).toBe('PC Home');
    expect(enrolled?.node.baseUrl).toBe('https://pc-home.ts.net');
    expect(getActiveGatewayBaseUrl()).toBe('https://pc-home.ts.net');
    expect(resolveActiveGatewayToken()).toBe('opn_tok_remote');
    expect(window.location.hash).toBe('');

    // Insecure remote HTTP in URL hash must be rejected AND stripped.
    window.location.hash =
      '#nodeName=Bad&gatewayUrl=http%3A%2F%2Fevil.example.com&gatewayToken=opn_tok_leak';
    const rejected = consumeHashGatewayEnrollment();
    expect(rejected).toBeUndefined();
    expect(window.location.hash).toBe('');
    expect(listGatewayNodes().some((n) => n.name === 'Bad')).toBe(false);
  });

  it('never fetches /__operon/gateway-token for remote node targets', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        hash: '',
        hostname: '127.0.0.1',
        pathname: '/',
        search: '',
      },
    });
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(Response.json({ status: 'ok' }, { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);

    try {
      const kernel = createMockKernel(undefined, {
        resolveBaseUrl: () => 'https://pc.ts.net',
        resolveToken: () => undefined,
        skipInitialWorkspaceRefresh: true,
      });
      await kernel.api.localGatewayFetch('/api/v1/health');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(String(fetchSpy.mock.calls[0]?.[0])).toBe(
        'https://pc.ts.net/api/v1/health',
      );
      expect(
        fetchSpy.mock.calls.some((call) =>
          String(call[0]).includes('/__operon/gateway-token'),
        ),
      ).toBe(false);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });
});

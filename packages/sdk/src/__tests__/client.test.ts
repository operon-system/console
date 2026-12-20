import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import {
  createGatewayEndpointFetch,
  createOperonClient,
  OperonApiError,
  subscribeOperonEvents,
} from '../index';

const sdkTestDir = dirname(fileURLToPath(import.meta.url));
// Standalone console checkouts (CI) provide the operon spec via OPERON_OPENAPI;
// inside the operon umbrella submodule the sibling path is used directly.
const openapiPath =
  process.env.OPERON_OPENAPI ??
  resolve(sdkTestDir, '../../../../../crates/cli/openapi.json');
const clientSourcePath = resolve(sdkTestDir, '../client.ts');

describe('@operon/sdk client & SSE', () => {
  it('covers 100% of REST endpoints declared in crates/cli/openapi.json', () => {
    const openapi = JSON.parse(readFileSync(openapiPath, 'utf8')) as {
      paths: Record<string, Record<string, unknown>>;
    };
    const clientSource = readFileSync(clientSourcePath, 'utf8');

    const uncovered: string[] = [];
    for (const [pathKey, spec] of Object.entries(openapi.paths)) {
      if (pathKey === '/api/v1/events') continue;
      const escaped = pathKey
        .replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
        .replaceAll(/\\\{[^}]+\\\}/g, String.raw`\$\{[^}]+\}`);
      const re = new RegExp(escaped);
      if (!re.test(clientSource)) {
        const methods = Object.keys(spec)
          .filter((m) => ['delete', 'get', 'patch', 'post', 'put'].includes(m))
          .map((m) => m.toUpperCase())
          .join(',');
        uncovered.push(`${methods} ${pathKey}`);
      }
    }

    expect(uncovered).toEqual([]);
  });

  it('calls typed gateway endpoints, injects bearer token, and handles empty 204 bodies', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async (url: string, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        expect(headers.get('Authorization')).toBe('Bearer secret-boot-token');

        if (url.endsWith('/api/v1/health')) {
          return Response.json(
            { message: 'ready', status: 'ok', version: '1.2.4' },
            { status: 200 },
          );
        }
        if (url.includes('/api/v1/browsers?scope=workspace')) {
          return Response.json([{ id: 'b1', name: 'Main' }], {
            status: 200,
          });
        }
        if (url.endsWith('/api/v1/tasks/bulk')) {
          return Response.json({ count: 2 }, { status: 200 });
        }
        if (url.endsWith('/api/v1/proxies/batch-import')) {
          return Response.json({ imported: 1, items: [] }, { status: 200 });
        }
        if (url.endsWith('/api/v1/system/ci-logs?includeContent=false')) {
          return Response.json(
            { cache: {}, files: [], logsDir: '/tmp/ci' },
            { status: 200 },
          );
        }
        if (url.endsWith('/api/v1/system/processes/run-1/output?afterSeq=5')) {
          return Response.json(
            {
              lines: [],
              nextSeq: 5,
              summary: { runId: 'run-1' },
              truncated: false,
            },
            { status: 200 },
          );
        }
        if (url.endsWith('/api/v1/browsers/batch') && init?.method === 'POST') {
          return Response.json({
            count: 2,
            created: [
              { id: 'prf_1', name: 'Batch 1' },
              { id: 'prf_2', name: 'Batch 2' },
            ],
            success: true,
          });
        }
        if (url.endsWith('/api/v1/secrets')) {
          return Response.json({ initialized: true, keyCount: 3 });
        }
        if (url.endsWith('/api/v1/access-tokens') && init?.method === 'GET') {
          return Response.json({
            items: [
              {
                createdAt: '2026-12-08T00:00:00Z',
                expiresAt: null,
                id: 'atk_1',
                lastUsedAt: null,
                name: 'CLI',
                revokedAt: null,
                status: 'active',
                tokenPrefix: 'opn_tok_test',
              },
            ],
          });
        }
        if (url.endsWith('/api/v1/access-tokens') && init?.method === 'POST') {
          return Response.json({
            record: {
              createdAt: '2026-12-08T00:00:00Z',
              expiresAt: null,
              id: 'atk_2',
              lastUsedAt: null,
              name: 'n8n',
              revokedAt: null,
              status: 'active',
              tokenPrefix: 'opn_tok_live',
            },
            token: 'opn_tok_live_secret',
          });
        }
        if (
          url.endsWith('/api/v1/access-tokens/atk_2/revoke') &&
          init?.method === 'POST'
        ) {
          return Response.json({
            createdAt: '2026-12-08T00:00:00Z',
            expiresAt: null,
            id: 'atk_2',
            lastUsedAt: null,
            name: 'n8n',
            revokedAt: '2026-12-08T01:00:00Z',
            status: 'revoked',
            tokenPrefix: 'opn_tok_live',
          });
        }
        if (url.endsWith('/api/v1/system/metrics')) {
          return Response.json({ cpuUsagePercent: 12.5 });
        }
        if (
          url.endsWith('/api/v1/browsers/settings') &&
          init?.method === 'GET'
        ) {
          return Response.json({
            engine: { type: 'chromium', headless: false },
            grid: { enabled: true },
          });
        }
        if (
          url.endsWith('/api/v1/tasks/t-empty') &&
          init?.method === 'DELETE'
        ) {
          return new Response(null, { status: 204 });
        }
        return Response.json(
          { error: 'Not found' },
          {
            status: 404,
          },
        );
      });

    const client = createOperonClient({
      baseUrl: 'http://127.0.0.1:8765/',
      fetch: fetchMock as typeof globalThis.fetch,
      token: async () => 'secret-boot-token',
    });

    const health = await client.health();
    expect(health.version).toBe('1.2.4');

    const browsers = await client.browsers.list({ scope: 'workspace' });
    expect(browsers).toHaveLength(1);

    const bulk = await client.tasks.bulkUpdate({
      ids: ['t1', 't2'],
      status: 'done',
    });
    expect(bulk.count).toBe(2);

    const imported = await client.proxies.batchImport({
      defaultProtocol: 'socks5',
      rawLines: '127.0.0.1:1080',
    });
    expect(imported.imported).toBe(1);

    const ciLogs = await client.system.ciLogs.list({ includeContent: false });
    expect(ciLogs.logsDir).toBe('/tmp/ci');

    const procPage = await client.system.processOutput('run-1', 5);
    expect(procPage.nextSeq).toBe(5);

    const secretsStatus = await client.secrets.status();
    expect(secretsStatus).toMatchObject({ initialized: true });

    const tokenList = await client.accessTokens.list();
    expect(tokenList.items).toHaveLength(1);
    const createdToken = await client.accessTokens.create({ name: 'n8n' });
    expect(createdToken.token).toBe('opn_tok_live_secret');
    const revokedToken = await client.accessTokens.revoke('atk_2');
    expect(revokedToken.status).toBe('revoked');

    const batchBrowsers = await client.browsers.batchCreate({
      count: 2,
      osPlatform: 'auto',
    });
    expect(batchBrowsers.count).toBe(2);
    expect(batchBrowsers.created).toHaveLength(2);

    const metrics = await client.system.metrics();
    expect(metrics).toMatchObject({ cpuUsagePercent: 12.5 });

    const settings = await client.browsers.settings.get();
    expect(settings).toMatchObject({ grid: { enabled: true } });

    const deletedTask = await client.tasks.remove('t-empty');
    expect(deletedTask).toBeUndefined();

    await expect(client.system.stopProcess('missing')).rejects.toThrowError(
      OperonApiError,
    );
  });

  it('adapts kernel localGatewayFetch into standard fetch, forwarding AbortSignal without double JSON serialization', async () => {
    const parseSpy = vi.spyOn(JSON, 'parse');
    const driversPayload = { activeVersion: '148', releases: [] };
    const invoker = vi.fn(async (endpoint: string) => {
      if (endpoint === '/api/v1/browsers/drivers') {
        return driversPayload;
      }
      return { id: 'p1' };
    });

    const client = createOperonClient({
      fetch: createGatewayEndpointFetch(invoker),
    });

    const drivers = await client.browsers.drivers.list();
    expect(drivers).toBe(driversPayload);
    expect(parseSpy).not.toHaveBeenCalled();
    expect(invoker).toHaveBeenCalledWith(
      '/api/v1/browsers/drivers',
      expect.objectContaining({
        method: 'GET',
        signal: expect.any(AbortSignal),
      }),
    );

    await client.proxies.create({ host: '127.0.0.1', port: 1080 });
    expect(invoker).toHaveBeenLastCalledWith(
      '/api/v1/proxies',
      expect.objectContaining({
        body: JSON.stringify({ host: '127.0.0.1', port: 1080 }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        signal: expect.any(AbortSignal),
      }),
    );

    const abortController = new AbortController();
    const pendingInvoker = vi.fn(() => new Promise<never>(() => {}));
    const abortClient = createOperonClient({
      fetch: createGatewayEndpointFetch(pendingInvoker),
    });
    const healthPromise = abortClient.health(abortController.signal);
    abortController.abort();
    await expect(healthPromise).rejects.toMatchObject({ name: 'AbortError' });
    parseSpy.mockRestore();
  });

  it('parses chunked SSE frames, tracks Last-Event-ID on reconnect, and stops cleanly', async () => {
    const encoder = new TextEncoder();
    const events: Array<{ event: unknown; name: string }> = [];
    const statuses: string[] = [];
    const receivedLastIds: Array<null | string> = [];
    let attempt = 0;

    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      const headers = new Headers(init?.headers);
      receivedLastIds.push(headers.get('Last-Event-ID'));
      attempt += 1;
      if (attempt === 1) {
        const stream1 = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                'id: evt-42\nevent: browser\ndata: {"type":"browser_run',
              ),
            );
            controller.enqueue(
              encoder.encode('ning","id":"prf_1"}\n\n: keepalive\n\n'),
            );
            controller.close();
          },
        });
        return new Response(stream1, { status: 200 });
      }
      const stream2 = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode('data: {"type":"task_changed"}\n\n'),
          );
        },
      });
      return new Response(stream2, { status: 200 });
    });

    const stop = subscribeOperonEvents({
      fetch: fetchMock as typeof globalThis.fetch,
      onEvent: (event, name) => events.push({ event, name }),
      onStatusChange: (status) => statuses.push(status),
      reconnectDelayMs: 5,
    });

    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(events).toEqual([
      { event: { id: 'prf_1', type: 'browser_running' }, name: 'browser' },
      { event: { type: 'task_changed' }, name: 'message' },
    ]);
    expect(receivedLastIds).toEqual([null, 'evt-42']);
    expect(statuses).toContain('open');

    stop();
    expect(statuses.at(-1)).toBe('closed');
  });
});

import { describe, expect, it, vi } from 'vitest';

import {
  createDaemonEndpointFetch,
  createOperonClient,
  OperonApiError,
  subscribeOperonEvents,
} from '../index';

describe('@operon/sdk client & SSE', () => {
  it('calls typed daemon endpoints with query params and JSON body', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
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

    await expect(client.system.stopProcess('missing')).rejects.toThrowError(
      OperonApiError,
    );
  });

  it('adapts kernel localDaemonFetch into standard fetch without extra init on GET', async () => {
    const invoker = vi.fn(async (endpoint: string) => {
      if (endpoint === '/api/v1/browsers/drivers') {
        return { activeVersion: '148', releases: [] };
      }
      return { id: 'p1' };
    });

    const client = createOperonClient({
      fetch: createDaemonEndpointFetch(invoker),
    });

    const drivers = await client.browsers.drivers.list();
    expect(drivers.activeVersion).toBe('148');
    expect(invoker).toHaveBeenCalledWith('/api/v1/browsers/drivers');

    await client.proxies.create({ host: '127.0.0.1', port: 1080 });
    expect(invoker).toHaveBeenLastCalledWith('/api/v1/proxies', {
      body: JSON.stringify({ host: '127.0.0.1', port: 1080 }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    });
  });

  it('parses chunked SSE frames and stops cleanly on unsubscribe', async () => {
    const encoder = new TextEncoder();
    const events: Array<{ event: unknown; name: string }> = [];
    const statuses: string[] = [];

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode('event: browser\ndata: {"type":"browser_on'),
        );
        controller.enqueue(
          encoder.encode('line","id":"prf_1"}\n\n: keepalive\n\n'),
        );
      },
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(stream, { status: 200 }));

    const stop = subscribeOperonEvents({
      fetch: fetchMock as typeof globalThis.fetch,
      onEvent: (event, name) => events.push({ event, name }),
      onStatusChange: (status) => statuses.push(status),
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(events).toEqual([
      { event: { id: 'prf_1', type: 'browser_online' }, name: 'browser' },
    ]);
    expect(statuses).toContain('open');

    stop();
    expect(statuses.at(-1)).toBe('closed');
  });
});

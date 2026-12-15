import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  registerGatewayTokenResolver,
  subscribeGatewayEvents,
} from '../gateway-events';

describe('subscribeGatewayEvents shared SSE hub', () => {
  afterEach(() => {
    registerGatewayTokenResolver(null);
    vi.unstubAllGlobals();
  });

  it('multiplexes subscribers over one authenticated fetch SSE stream without query tokens', async () => {
    const encoder = new TextEncoder();
    const requestLog: Array<{ auth: null | string; url: string }> = [];
    let aborted = false;
    let streamController!: ReadableStreamDefaultController<Uint8Array>;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        requestLog.push({
          auth: headers.get('Authorization'),
          url: String(input),
        });
        init?.signal?.addEventListener('abort', () => {
          aborted = true;
          try {
            streamController?.close();
          } catch {
            // already closed
          }
        });

        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            streamController = controller;
          },
        });
        return new Response(body, {
          headers: { 'Content-Type': 'text/event-stream' },
          status: 200,
        });
      },
    );

    vi.stubGlobal('fetch', fetchMock);
    registerGatewayTokenResolver(async () => 'ephemeral-boot-token');

    const eventsA: string[] = [];
    const eventsB: string[] = [];
    let openedA = false;
    let openedB = false;

    const unsubA = subscribeGatewayEvents(8765, {
      onEvent: (evt) => eventsA.push(evt.type),
      onOpen: () => {
        openedA = true;
      },
    });

    await vi.waitFor(() => {
      expect(openedA).toBe(true);
    });

    const unsubB = subscribeGatewayEvents(8765, {
      onEvent: (evt) => eventsB.push(evt.type),
      onOpen: () => {
        openedB = true;
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestLog[0]).toEqual({
      auth: 'Bearer ephemeral-boot-token',
      url: 'http://127.0.0.1:8765/api/v1/events',
    });
    expect(requestLog[0]?.url).not.toContain('token=');
    expect(openedB).toBe(true);

    streamController.enqueue(
      encoder.encode('data: {"type":"browser_running"}\n\n'),
    );

    await vi.waitFor(() => {
      expect(eventsA).toEqual(['browser_running']);
      expect(eventsB).toEqual(['browser_running']);
    });

    unsubA();
    expect(aborted).toBe(false);

    unsubB();
    expect(aborted).toBe(true);
  });
});

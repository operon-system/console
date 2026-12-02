import { afterEach, describe, expect, it, vi } from 'vitest';

import { subscribeDaemonEvents } from '../daemon-events';

describe('subscribeDaemonEvents shared SSE hub', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('multiplexes multiple subscribers over one EventSource per port and closes only when empty', () => {
    const instances: FakeEventSource[] = [];

    class FakeEventSource {
      static readonly CLOSED = 2;
      static readonly CONNECTING = 0;
      static readonly OPEN = 1;

      closed = false;
      readyState = FakeEventSource.CONNECTING;
      private readonly handlers = new Map<
        string,
        Array<(evt: MessageEvent) => void>
      >();

      constructor(public readonly url: string) {
        instances.push(this);
      }

      addEventListener(type: string, cb: (evt: MessageEvent) => void) {
        const list = this.handlers.get(type) ?? [];
        list.push(cb);
        this.handlers.set(type, list);
      }

      close() {
        this.closed = true;
        this.readyState = FakeEventSource.CLOSED;
      }

      emit(type: string, data?: string) {
        const evt = { data: data ?? '' } as MessageEvent;
        for (const cb of this.handlers.get(type) ?? []) {
          cb(evt);
        }
      }
    }

    vi.stubGlobal('EventSource', FakeEventSource);

    const eventsA: string[] = [];
    const eventsB: string[] = [];
    let openedB = false;

    const unsubA = subscribeDaemonEvents(8765, {
      onEvent: (evt) => eventsA.push(evt.type),
    });

    const source = instances[0];
    if (!source) {
      throw new Error('Expected FakeEventSource instance');
    }

    source.readyState = FakeEventSource.OPEN;
    source.emit('open');

    const unsubB = subscribeDaemonEvents(8765, {
      onEvent: (evt) => eventsB.push(evt.type),
      onOpen: () => {
        openedB = true;
      },
    });

    expect(instances).toHaveLength(1);
    expect(source.url).toBe('http://127.0.0.1:8765/api/v1/events');
    expect(openedB).toBe(true);

    source.emit('message', JSON.stringify({ type: 'browser_online' }));
    expect(eventsA).toEqual(['browser_online']);
    expect(eventsB).toEqual(['browser_online']);

    unsubA();
    expect(source.closed).toBe(false);

    unsubB();
    expect(source.closed).toBe(true);
  });
});

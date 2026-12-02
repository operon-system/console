import type { OperonEvent } from '@operon/sdk';

export type DaemonSseStatus = 'connecting' | 'error' | 'open';

export interface DaemonEventListener {
  onError?: (status: DaemonSseStatus) => void;
  onEvent?: (event: OperonEvent, rawData: string) => void;
  onOpen?: () => void;
}

interface DaemonSseHub {
  listeners: Set<DaemonEventListener>;
  source: EventSource | null;
  status: DaemonSseStatus;
}

let cachedTokenResolver: (() => string | undefined) | null = null;

/**
 * Registers a synchronous reader for the loopback bearer token so shared browser
 * `EventSource` subscriptions can authenticate via `?token=...`.
 */
export function registerDaemonTokenResolver(
  resolver: (() => string | undefined) | null,
): void {
  cachedTokenResolver = resolver;
}

const daemonSseHubs = new Map<number, DaemonSseHub>();

function getOrCreateHub(port: number): DaemonSseHub {
  let hub = daemonSseHubs.get(port);
  if (!hub) {
    hub = {
      listeners: new Set(),
      source: null,
      status: 'connecting',
    };
    daemonSseHubs.set(port, hub);
  }
  return hub;
}

function ensureHubSource(port: number, hub: DaemonSseHub) {
  if (typeof EventSource === 'undefined' || hub.source) return;
  try {
    hub.status = 'connecting';
    const token = cachedTokenResolver?.()?.trim();
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    const source = new EventSource(
      `http://127.0.0.1:${port}/api/v1/events${qs}`,
    );

    source.addEventListener('open', () => {
      hub.status = 'open';
      for (const listener of hub.listeners) {
        listener.onOpen?.();
      }
    });

    source.addEventListener('error', () => {
      const nextStatus: DaemonSseStatus =
        source.readyState === EventSource.CONNECTING ? 'connecting' : 'error';
      hub.status = nextStatus;
      for (const listener of hub.listeners) {
        listener.onError?.(nextStatus);
      }
    });

    source.addEventListener('message', (evt) => {
      const rawData = String(evt.data);
      let parsed: OperonEvent;
      try {
        const value = JSON.parse(rawData) as unknown;
        if (!value || typeof value !== 'object') return;
        parsed = value as OperonEvent;
      } catch {
        return;
      }

      if (hub.status !== 'open') {
        hub.status = 'open';
        for (const listener of hub.listeners) {
          listener.onOpen?.();
        }
      }

      for (const listener of hub.listeners) {
        listener.onEvent?.(parsed, rawData);
      }
    });

    hub.source = source;
  } catch {
    hub.status = 'error';
    for (const listener of hub.listeners) {
      listener.onError?.('error');
    }
  }
}

/**
 * Subscribe to the device-local daemon SSE stream via a single multiplexed
 * `EventSource` connection per port. Avoids browser HTTP/1.1 connection exhaustion.
 */
export function subscribeDaemonEvents(
  port: number,
  listener: DaemonEventListener,
): () => void {
  const hub = getOrCreateHub(port);
  hub.listeners.add(listener);
  ensureHubSource(port, hub);

  if (hub.source && hub.status === 'open') {
    listener.onOpen?.();
  }

  return () => {
    hub.listeners.delete(listener);
    if (hub.listeners.size === 0) {
      hub.source?.close();
      hub.source = null;
      hub.status = 'connecting';
      daemonSseHubs.delete(port);
    }
  };
}

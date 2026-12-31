import type { AuthTokenProvider, OperonEvent } from '@operon/sdk';

import { subscribeOperonEvents } from '@operon/sdk';

import { resolveGatewayBaseUrl } from './gateway-nodes';

export type GatewaySseStatus = 'connecting' | 'error' | 'open';

export interface GatewayEventListener {
  onError?: (status: GatewaySseStatus) => void;
  onEvent?: (event: OperonEvent, rawData: string) => void;
  onOpen?: () => void;
}

interface GatewaySseHub {
  listeners: Set<GatewayEventListener>;
  status: GatewaySseStatus;
  stop: (() => void) | null;
}

let cachedTokenResolver: AuthTokenProvider | null = null;

/**
 * Registers a token reader for the loopback bearer token so shared gateway
 * SSE subscriptions authenticate via the `Authorization: Bearer` header.
 */
export function registerGatewayTokenResolver(
  resolver: AuthTokenProvider | null,
): void {
  cachedTokenResolver = resolver;
}

const gatewaySseHubs = new Map<string, GatewaySseHub>();

function getOrCreateHub(baseUrl: string): GatewaySseHub {
  let hub = gatewaySseHubs.get(baseUrl);
  if (!hub) {
    hub = {
      listeners: new Set(),
      status: 'connecting',
      stop: null,
    };
    gatewaySseHubs.set(baseUrl, hub);
  }
  return hub;
}

function ensureHubSource(baseUrl: string, hub: GatewaySseHub) {
  if (typeof fetch === 'undefined' || hub.stop) return;
  hub.status = 'connecting';
  hub.stop = subscribeOperonEvents({
    baseUrl,
    token: () =>
      typeof cachedTokenResolver === 'function'
        ? cachedTokenResolver()
        : (cachedTokenResolver ?? undefined),
    onEvent: (parsed) => {
      if (hub.status !== 'open') {
        hub.status = 'open';
        for (const listener of hub.listeners) {
          listener.onOpen?.();
        }
      }
      let rawData: null | string = null;
      for (const listener of hub.listeners) {
        if (!listener.onEvent) continue;
        if (listener.onEvent.length > 1) {
          rawData ??= JSON.stringify(parsed);
          listener.onEvent(parsed, rawData);
        } else {
          (listener.onEvent as (event: OperonEvent) => void)(parsed);
        }
      }
    },
    onStatusChange: (nextStatus) => {
      if (nextStatus === 'closed') return;
      if (nextStatus === 'open') {
        hub.status = 'open';
        for (const listener of hub.listeners) {
          listener.onOpen?.();
        }
        return;
      }
      hub.status = nextStatus;
      for (const listener of hub.listeners) {
        listener.onError?.(nextStatus);
      }
    },
  });
}

/**
 * Subscribe to the device-local or enrolled remote gateway SSE stream via a
 * single multiplexed authenticated fetch stream per origin.
 */
export function subscribeGatewayEvents(
  target: number | string,
  listener: GatewayEventListener,
): () => void {
  const baseUrl = resolveGatewayBaseUrl(target);
  const hub = getOrCreateHub(baseUrl);
  hub.listeners.add(listener);
  ensureHubSource(baseUrl, hub);

  if (hub.stop && hub.status === 'open') {
    listener.onOpen?.();
  }

  return () => {
    hub.listeners.delete(listener);
    if (hub.listeners.size === 0) {
      hub.stop?.();
      hub.stop = null;
      hub.status = 'connecting';
      gatewaySseHubs.delete(baseUrl);
    }
  };
}

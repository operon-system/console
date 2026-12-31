import { computed, ref } from 'vue';

import { subscribeGatewayEvents, useKernel } from '@operon/kernel';

import { defineStore } from 'pinia';

export type BrowserSseStatus = 'connecting' | 'error' | 'open';

export interface BrowserSseEvent {
  action?: string;
  category: 'driver' | 'session' | 'system';
  id: string;
  message: string;
  severity: 'error' | 'info' | 'success' | 'warning';
  targetId?: string;
  timestamp: string;
  type: string;
  workspaceId?: string;
}

export type GatewaySseListener = (data: Record<string, any>) => void;

const MAX_SSE_EVENTS = 100;

/**
 * Owns the shared gateway Server-Sent Events connection and telemetry log buffer.
 * Domain stores (`browsers`, `browser-drivers`, `proxies`) register handlers here
 * instead of coupling to one monolithic store (Dependency Inversion).
 */
export const useBrowserEventsStore = defineStore('browsers:events', () => {
  const kernel = useKernel();

  const sseStatus = ref<BrowserSseStatus>('connecting');
  const lastEventAt = ref<null | string>(null);
  const liveEvents = ref<BrowserSseEvent[]>([]);

  const listeners = new Set<GatewaySseListener>();
  let unsubscribeSse: (() => void) | null = null;
  let sseSeq = 0;

  function recordLiveEvent(entry: Omit<BrowserSseEvent, 'id' | 'timestamp'>) {
    const now = new Date().toISOString();
    sseSeq += 1;
    lastEventAt.value = now;
    liveEvents.value = [
      {
        ...entry,
        id: `sse-${sseSeq}`,
        timestamp: now,
      },
      ...liveEvents.value,
    ].slice(0, MAX_SSE_EVENTS);
  }

  function clearLiveEvents() {
    liveEvents.value = [];
  }

  function filterScopedEvents(
    scope: 'all' | 'workspace',
    activeWorkspaceId: string,
  ): BrowserSseEvent[] {
    if (scope === 'all') {
      return liveEvents.value;
    }
    return liveEvents.value.filter(
      (evt) =>
        evt.category === 'driver' ||
        evt.type === 'workspace_switched' ||
        !evt.workspaceId ||
        evt.workspaceId === activeWorkspaceId,
    );
  }

  function onGatewayEvent(listener: GatewaySseListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function subscribeEvents() {
    if (unsubscribeSse) return;
    sseStatus.value = 'connecting';
    unsubscribeSse = subscribeGatewayEvents(
      kernel.api.gatewayBaseUrl ?? kernel.api.gatewayPort,
      {
        onError: (nextStatus) => {
          sseStatus.value = nextStatus;
        },
        onEvent: (event) => {
          const data = event as Record<string, any>;
          sseStatus.value = 'open';
          for (const listener of listeners) {
            listener(data);
          }
        },
        onOpen: () => {
          sseStatus.value = 'open';
        },
      },
    );
  }

  function unsubscribeEvents() {
    if (unsubscribeSse) {
      unsubscribeSse();
      unsubscribeSse = null;
    }
    sseStatus.value = 'connecting';
  }

  const eventCount = computed(() => liveEvents.value.length);

  return {
    clearLiveEvents,
    eventCount,
    filterScopedEvents,
    lastEventAt,
    liveEvents,
    onGatewayEvent,
    recordLiveEvent,
    sseStatus,
    subscribeEvents,
    unsubscribeEvents,
  };
});

import type { Ref } from 'vue';

import { ref, shallowRef } from 'vue';

export interface SecondarySidebarHostBridge {
  close: () => void;
  isOpen: () => boolean;
  open: () => void;
  toggle: () => void;
}

export interface SecondarySidebarBridgeState {
  fallbackOpen: Ref<boolean>;
  hostController: Ref<null | SecondarySidebarHostBridge>;
  targetMounted: Ref<boolean>;
}

const BRIDGE_SYMBOL = Symbol.for('OPERON_SECONDARY_SIDEBAR_BRIDGE');

export function getSecondarySidebarBridge(): SecondarySidebarBridgeState {
  const host = globalThis as Record<PropertyKey, unknown>;
  const existing = host[BRIDGE_SYMBOL] as
    | SecondarySidebarBridgeState
    | undefined;
  if (existing) {
    return existing;
  }
  const created: SecondarySidebarBridgeState = {
    fallbackOpen: ref(false),
    hostController: shallowRef(null),
    targetMounted: ref(false),
  };
  host[BRIDGE_SYMBOL] = created;
  return created;
}

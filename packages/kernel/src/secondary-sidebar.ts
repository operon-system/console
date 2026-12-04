import type { ComputedRef, Ref } from 'vue';

import { computed, ref, shallowRef } from 'vue';

export interface SecondarySidebarHostController {
  close: () => void;
  isOpen: () => boolean;
  open: () => void;
  toggle: () => void;
}

interface SecondarySidebarBridgeState {
  fallbackOpen: Ref<boolean>;
  hostController: Ref<null | SecondarySidebarHostController>;
  targetMounted: Ref<boolean>;
}

const BRIDGE_SYMBOL = Symbol.for('OPERON_SECONDARY_SIDEBAR_BRIDGE');

function getBridgeState(): SecondarySidebarBridgeState {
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

/**
 * Registers the host shell's Secondary Side Bar (Ctrl+Alt+B) controller.
 * Returns a cleanup callback to unregister when the layout unmounts.
 */
export function registerSecondarySidebarHost(
  controller: SecondarySidebarHostController,
): () => void {
  const state = getBridgeState();
  state.hostController.value = controller;
  return () => {
    if (state.hostController.value === controller) {
      state.hostController.value = null;
      state.targetMounted.value = false;
    }
  };
}

/**
 * Marks whether the `#__operon_secondary_sidebar_slot` teleport target element is mounted in DOM.
 */
export function setSecondarySidebarTargetMounted(mounted: boolean): void {
  getBridgeState().targetMounted.value = mounted;
}

export interface SecondarySidebarControl {
  close: () => void;
  hasHost: ComputedRef<boolean>;
  isOpen: ComputedRef<boolean>;
  isTargetMounted: ComputedRef<boolean>;
  open: () => void;
  toggle: () => void;
}

/**
 * Composable for micro-apps and shell components to inspect and toggle the global Secondary Side Bar.
 */
export function useSecondarySidebar(): SecondarySidebarControl {
  const state = getBridgeState();

  const hasHost = computed(() => Boolean(state.hostController.value));
  const isTargetMounted = computed(() => state.targetMounted.value);
  const isOpen = computed(() =>
    state.hostController.value
      ? state.hostController.value.isOpen()
      : state.fallbackOpen.value,
  );

  function open() {
    if (state.hostController.value) {
      state.hostController.value.open();
      return;
    }
    state.fallbackOpen.value = true;
  }

  function close() {
    if (state.hostController.value) {
      state.hostController.value.close();
      return;
    }
    state.fallbackOpen.value = false;
  }

  function toggle() {
    if (state.hostController.value) {
      state.hostController.value.toggle();
      return;
    }
    state.fallbackOpen.value = !state.fallbackOpen.value;
  }

  return {
    close,
    hasHost,
    isOpen,
    isTargetMounted,
    open,
    toggle,
  };
}

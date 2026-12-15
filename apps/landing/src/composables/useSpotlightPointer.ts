import type { Ref } from 'vue';

import { onBeforeUnmount, onMounted } from 'vue';

interface PointerState {
  clientX: number;
  clientY: number;
  rafId: number;
}

const activeTargets = new Set<HTMLElement>();
const pointerState: PointerState = {
  clientX: 0,
  clientY: 0,
  rafId: 0,
};
let listening = false;

function shouldTrackPointer(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  const prefersReduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  return !prefersReduced && finePointer;
}

function flushPointerPositions(): void {
  pointerState.rafId = 0;
  if (typeof window === 'undefined') {
    return;
  }

  const width = Math.max(window.innerWidth, 1);
  const xp = Math.min(Math.max(pointerState.clientX / width, 0), 1);
  const measurements: Array<{ el: HTMLElement; x: number; y: number }> = [];

  for (const el of activeTargets) {
    const rect = el.getBoundingClientRect();
    measurements.push({
      el,
      x: pointerState.clientX - rect.left,
      y: pointerState.clientY - rect.top,
    });
  }

  for (const item of measurements) {
    item.el.style.setProperty('--spot-x', `${item.x.toFixed(1)}px`);
    item.el.style.setProperty('--spot-y', `${item.y.toFixed(1)}px`);
    item.el.style.setProperty('--spot-xp', xp.toFixed(4));
  }
}

function handleWindowPointerMove(event: PointerEvent): void {
  pointerState.clientX = event.clientX;
  pointerState.clientY = event.clientY;
  if (pointerState.rafId === 0 && typeof requestAnimationFrame === 'function') {
    pointerState.rafId = requestAnimationFrame(flushPointerPositions);
  }
}

function attachGlobalListener(): void {
  if (listening || !shouldTrackPointer()) {
    return;
  }
  window.addEventListener('pointermove', handleWindowPointerMove, {
    passive: true,
  });
  listening = true;
}

function detachGlobalListener(): void {
  if (!listening || typeof window === 'undefined') {
    return;
  }
  window.removeEventListener('pointermove', handleWindowPointerMove);
  if (pointerState.rafId !== 0 && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(pointerState.rafId);
    pointerState.rafId = 0;
  }
  listening = false;
}

/**
 * Subscribe a card element ref to the shared viewport `pointermove` tracker
 * so nearby borders illuminate without attaching per-card listeners.
 */
export function useSpotlightTarget(
  targetRef: Ref<HTMLElement | null | undefined>,
): void {
  let registeredEl: HTMLElement | null = null;

  onMounted(() => {
    const el = targetRef.value;
    if (!(el instanceof HTMLElement) || !shouldTrackPointer()) {
      return;
    }
    registeredEl = el;
    activeTargets.add(el);
    attachGlobalListener();
  });

  onBeforeUnmount(() => {
    if (registeredEl) {
      activeTargets.delete(registeredEl);
      registeredEl = null;
    }
    if (activeTargets.size === 0) {
      detachGlobalListener();
    }
  });
}

import type { MaybeRefOrGetter, Ref } from 'vue';

import { onScopeDispose, ref, toValue, watch } from 'vue';

export interface UseDelayedLoadingOptions {
  /** Delay before showing loading UI so fast local responses do not flicker. */
  delayMs?: number;
  /** Minimum time to stay visible once activated. */
  minDurationMs?: number;
}

/**
 * Gates a loading indicator behind a grace delay so quick responses settle
 * directly into real content without a skeleton flash.
 */
export function useDelayedLoading(
  active: MaybeRefOrGetter<boolean>,
  options: UseDelayedLoadingOptions = {},
): Ref<boolean> {
  const delayMs = options.delayMs ?? 120;
  const minDurationMs = options.minDurationMs ?? 180;

  const visible = ref(false);
  let delayTimer: null | ReturnType<typeof setTimeout> = null;
  let hideTimer: null | ReturnType<typeof setTimeout> = null;
  let shownAt = 0;

  function clearDelayTimer() {
    if (delayTimer) {
      clearTimeout(delayTimer);
      delayTimer = null;
    }
  }

  function clearHideTimer() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function show() {
    clearHideTimer();
    if (!visible.value) {
      visible.value = true;
      shownAt = Date.now();
    }
  }

  watch(
    () => Boolean(toValue(active)),
    (isActive) => {
      if (isActive) {
        clearHideTimer();
        if (visible.value || delayTimer) {
          return;
        }
        if (delayMs <= 0) {
          show();
          return;
        }
        delayTimer = setTimeout(() => {
          delayTimer = null;
          if (toValue(active)) {
            show();
          }
        }, delayMs);
        return;
      }

      clearDelayTimer();
      if (!visible.value) {
        return;
      }
      const elapsed = Date.now() - shownAt;
      const remaining = minDurationMs - elapsed;
      if (remaining <= 0) {
        visible.value = false;
        return;
      }
      clearHideTimer();
      hideTimer = setTimeout(() => {
        hideTimer = null;
        if (!toValue(active)) {
          visible.value = false;
        }
      }, remaining);
    },
    { flush: 'sync', immediate: true },
  );

  onScopeDispose(() => {
    clearDelayTimer();
    clearHideTimer();
  });

  return visible;
}

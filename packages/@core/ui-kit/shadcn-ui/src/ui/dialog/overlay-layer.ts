import type { CSSProperties } from 'vue';

import { computed } from 'vue';

import { injectDialogRootContext } from 'reka-ui';

/**
 * Resolves effective open/modal state from Reka DialogRoot/AlertDialogRoot context
 * when callers omit `:open` or `:modal` on `*Content`, and computes paired
 * overlay/content z-index styles (`overlay = zIndex - 1`).
 */
export function useResolvedDialogLayer(options: {
  modal?: () => boolean | undefined;
  open?: () => boolean | undefined;
  zIndex?: () => number | undefined;
}) {
  const rootContext = injectDialogRootContext(null);

  const resolvedOpen = computed(
    () => options.open?.() ?? rootContext?.open.value ?? false,
  );
  const resolvedModal = computed(
    () => options.modal?.() ?? rootContext?.modal.value ?? true,
  );
  const showOverlay = computed(() => resolvedOpen.value && resolvedModal.value);

  const overlayZIndex = computed(() => {
    const z = options.zIndex?.();
    return z === undefined ? undefined : z - 1;
  });

  const contentZIndexStyle = computed((): CSSProperties => {
    const z = options.zIndex?.();
    return z === undefined ? {} : { zIndex: z };
  });

  const overlayZIndexStyle = computed((): CSSProperties => {
    return overlayZIndex.value === undefined
      ? {}
      : { zIndex: overlayZIndex.value };
  });

  return {
    contentZIndexStyle,
    overlayZIndex,
    overlayZIndexStyle,
    resolvedModal,
    resolvedOpen,
    showOverlay,
  };
}

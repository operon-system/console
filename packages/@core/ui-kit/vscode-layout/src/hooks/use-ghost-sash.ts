import type { GhostSashStartOptions } from '../types';

import { ref } from 'vue';

/**
 * Tracks horizontal drag resizing with a GPU-composited ghost sash and commits width on release.
 */
export function useGhostSash() {
  const isDragging = ref(false);
  const ghostOffsetX = ref(0);
  const isSnapClose = ref(false);
  let cleanup: (() => void) | null = null;

  function endDrag() {
    cleanup?.();
  }

  function startDrag(event: MouseEvent, options: GhostSashStartOptions) {
    event.preventDefault();
    endDrag();

    const {
      collapseThreshold = 120,
      initialWidth,
      maxWidth,
      minWidth,
      onCommit,
      onSnapClose,
      side = 'left',
    } = options;

    const direction = side === 'right' ? -1 : 1;
    const startX = event.clientX;
    let rawWidth = initialWidth;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;

    isDragging.value = true;
    ghostOffsetX.value = 0;
    isSnapClose.value = false;
    document.documentElement.dataset.workbenchResizing = 'true';
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const clampWidth = (value: number) =>
      Math.round(Math.min(maxWidth, Math.max(minWidth, value)));

    const onMove = (moveEvent: MouseEvent) => {
      rawWidth = initialWidth + (moveEvent.clientX - startX) * direction;
      if (rawWidth < collapseThreshold) {
        isSnapClose.value = true;
        const offset = Math.max(
          -initialWidth,
          Math.round(rawWidth - initialWidth),
        );
        ghostOffsetX.value = offset * direction;
        return;
      }
      isSnapClose.value = false;
      ghostOffsetX.value = (clampWidth(rawWidth) - initialWidth) * direction;
    };

    const onUp = () => {
      const shouldSnapClose = rawWidth < collapseThreshold;
      const committedWidth = clampWidth(rawWidth);
      endDrag();
      if (shouldSnapClose && onSnapClose) {
        onSnapClose();
        return;
      }
      onCommit(committedWidth);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);

    cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      delete document.documentElement.dataset.workbenchResizing;
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      isDragging.value = false;
      ghostOffsetX.value = 0;
      isSnapClose.value = false;
      cleanup = null;
    };
  }

  return {
    endDrag,
    ghostOffsetX,
    isDragging,
    isSnapClose,
    startDrag,
  };
}

import type { GhostSashStartOptions } from '../types';

import { ref } from 'vue';

/**
 * Tracks horizontal or vertical drag resizing with a GPU-composited ghost sash and commits size on release.
 */
export function useGhostSash() {
  const isDragging = ref(false);
  const ghostOffsetX = ref(0);
  const ghostOffsetY = ref(0);
  const isSnapClose = ref(false);
  let cleanup: (() => void) | null = null;

  function endDrag() {
    cleanup?.();
  }

  function startDrag(event: MouseEvent, options: GhostSashStartOptions) {
    event.preventDefault();
    endDrag();

    const {
      axis = options.side === 'bottom' ? 'vertical' : 'horizontal',
      collapseThreshold = 120,
      onCommit,
      onSnapClose,
      side = axis === 'vertical' ? 'bottom' : 'left',
    } = options;

    const initialSize = options.initialSize ?? options.initialWidth ?? 240;
    const minSize = options.minSize ?? options.minWidth ?? 140;
    const maxSize = options.maxSize ?? options.maxWidth ?? 640;

    const isVertical = axis === 'vertical';
    const direction = side === 'right' || side === 'bottom' ? -1 : 1;
    const startCoord = isVertical ? event.clientY : event.clientX;
    let rawSize = initialSize;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;

    isDragging.value = true;
    ghostOffsetX.value = 0;
    ghostOffsetY.value = 0;
    isSnapClose.value = false;
    document.documentElement.dataset.workbenchResizing = 'true';
    document.body.style.cursor = isVertical ? 'row-resize' : 'col-resize';
    document.body.style.userSelect = 'none';

    const clampSize = (value: number) =>
      Math.round(Math.min(maxSize, Math.max(minSize, value)));

    const onMove = (moveEvent: MouseEvent) => {
      const currentCoord = isVertical ? moveEvent.clientY : moveEvent.clientX;
      rawSize = initialSize + (currentCoord - startCoord) * direction;

      let offset: number;
      if (rawSize < collapseThreshold) {
        isSnapClose.value = true;
        offset =
          Math.max(-initialSize, Math.round(rawSize - initialSize)) * direction;
      } else {
        isSnapClose.value = false;
        offset = (clampSize(rawSize) - initialSize) * direction;
      }

      if (isVertical) {
        ghostOffsetY.value = offset;
      } else {
        ghostOffsetX.value = offset;
      }
    };

    const onUp = () => {
      const shouldSnapClose = rawSize < collapseThreshold;
      const committedSize = clampSize(rawSize);
      endDrag();
      if (shouldSnapClose && onSnapClose) {
        onSnapClose();
        return;
      }
      onCommit(committedSize);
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
      ghostOffsetY.value = 0;
      isSnapClose.value = false;
      cleanup = null;
    };
  }

  return {
    endDrag,
    ghostOffsetX,
    ghostOffsetY,
    isDragging,
    isSnapClose,
    startDrag,
  };
}

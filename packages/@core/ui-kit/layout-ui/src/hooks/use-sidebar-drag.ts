import { ref } from 'vue';

interface UseSidebarDragOptions {
  initialWidth: number;
  maxWidth: number;
  minWidth: number;
  onCommit: (width: number) => void;
}

/**
 * Tracks horizontal drag resizing for desktop sidebars using a GPU-composited
 * ghost sash (translate3d) and commits width once on pointer release to avoid
 * continuous Flexbox/DataGrid layout reflow during dragging.
 */
export function useSidebarDrag() {
  const isDragging = ref(false);
  const ghostOffsetX = ref(0);
  let cleanup: (() => void) | null = null;

  function endDrag() {
    cleanup?.();
  }

  function startDrag(event: MouseEvent, options: UseSidebarDragOptions) {
    event.preventDefault();
    endDrag();

    const { initialWidth, maxWidth, minWidth, onCommit } = options;
    const startX = event.clientX;
    let currentWidth = initialWidth;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;

    isDragging.value = true;
    ghostOffsetX.value = 0;
    document.documentElement.dataset.sidebarResizing = 'true';
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const clamp = (value: number) =>
      Math.round(Math.min(maxWidth, Math.max(minWidth, value)));

    const onMove = (moveEvent: MouseEvent) => {
      currentWidth = clamp(initialWidth + (moveEvent.clientX - startX));
      ghostOffsetX.value = currentWidth - initialWidth;
    };

    const onUp = () => {
      const committedWidth = clamp(currentWidth);
      endDrag();
      onCommit(committedWidth);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);

    cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      delete document.documentElement.dataset.sidebarResizing;
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      isDragging.value = false;
      ghostOffsetX.value = 0;
      cleanup = null;
    };
  }

  return {
    endDrag,
    get ghostOffsetX() {
      return ghostOffsetX.value;
    },
    get isDragging() {
      return isDragging.value;
    },
    startDrag,
  };
}

import { ref } from 'vue';

interface UseSidebarDragOptions {
  initialWidth: number;
  maxWidth: number;
  minWidth: number;
  onCommit: (width: number) => void;
}

/**
 * Tracks horizontal drag resizing for desktop sidebars using CSS variable width updates.
 */
export function useSidebarDrag() {
  const isDragging = ref(false);
  const dragWidth = ref<null | number>(null);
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
    dragWidth.value = initialWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const clamp = (value: number) =>
      Math.round(Math.min(maxWidth, Math.max(minWidth, value)));

    const onMove = (moveEvent: MouseEvent) => {
      currentWidth = clamp(initialWidth + (moveEvent.clientX - startX));
      dragWidth.value = currentWidth;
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
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      isDragging.value = false;
      dragWidth.value = null;
      cleanup = null;
    };
  }

  return {
    dragWidth,
    endDrag,
    get isDragging() {
      return isDragging.value;
    },
    startDrag,
  };
}

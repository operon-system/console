import { onBeforeUnmount, onMounted } from 'vue';

export interface PlayShortcutsOptions {
  active?: () => boolean;
  canAdvance: () => boolean;
  canGoNext?: () => boolean;
  canGoPrevious: () => boolean;
  getOptionCount: () => number;
  hasSelection: () => boolean;
  isChecked: () => boolean;
  isExamMode: () => boolean;
  isSubmitting: () => boolean;
  onAdvance: () => void;
  onCheck: () => void;
  onNext?: () => void;
  onPrevious: () => void;
  onSelectOption: (index: number) => void;
}

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [contenteditable=""]';
const OPTION_CONTROL_SELECTOR = '[role="radio"], [role="checkbox"]';
const OPEN_OVERLAY_SELECTOR = [
  'dialog[open]',
  '[role="dialog"]:not([data-state="closed"])',
  '[role="alertdialog"]:not([data-state="closed"])',
  '[role="menu"]:not([data-state="closed"])',
  '[role="listbox"]:not([data-state="closed"])',
  '[data-slot="dialog-content"]:not([data-state="closed"])',
  '[data-slot="sheet-content"]:not([data-state="closed"])',
  '[data-slot="drawer-content"]:not([data-state="closed"])',
  '[data-slot="dropdown-menu-content"]:not([data-state="closed"])',
].join(', ');

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) return true;
  return Boolean(el.closest(EDITABLE_SELECTOR));
}

function isOverlayOpen(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.querySelector(OPEN_OVERLAY_SELECTOR) !== null
  );
}

export function usePlayShortcuts(options: PlayShortcutsOptions) {
  function handleKeydown(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      (options.active && !options.active())
    ) {
      return;
    }
    const optionCount = options.getOptionCount();
    if (optionCount === 0 || isOverlayOpen()) return;

    let target: Element | null = null;
    if (event.target instanceof Element) {
      target = event.target;
    } else if (typeof document !== 'undefined') {
      target = document.activeElement;
    }
    if (isEditableElement(target)) return;

    if (['1', '2', '3', '4', '5'].includes(event.key)) {
      const idx = Number.parseInt(event.key, 10) - 1;
      if (idx < optionCount) {
        event.preventDefault();
        options.onSelectOption(idx);
      }
      return;
    }

    const letterIdx = ['a', 'b', 'c', 'd', 'e'].indexOf(
      event.key.toLowerCase(),
    );
    if (letterIdx !== -1 && letterIdx < optionCount) {
      event.preventDefault();
      options.onSelectOption(letterIdx);
      return;
    }

    if (event.key === 'ArrowLeft') {
      if (options.canGoPrevious()) {
        event.preventDefault();
        options.onPrevious();
      }
      return;
    }

    if (event.key === 'ArrowRight') {
      const canNext = options.canGoNext
        ? options.canGoNext()
        : options.canAdvance();
      if (canNext) {
        event.preventDefault();
        if (options.onNext) options.onNext();
        else options.onAdvance();
      }
      return;
    }

    if (event.key === 'Enter') {
      const interactive = target?.closest('a, button');
      // Option buttons are <button role="radio|checkbox">; let Enter check/advance instead of re-clicking them.
      if (interactive && !interactive.matches(OPTION_CONTROL_SELECTOR)) return;
      if (options.isExamMode() && !options.isSubmitting()) {
        event.preventDefault();
        options.onAdvance();
      } else if (!options.isChecked() && options.hasSelection()) {
        event.preventDefault();
        options.onCheck();
      } else if (options.isChecked() && !options.isSubmitting()) {
        event.preventDefault();
        options.onAdvance();
      }
    }
  }

  onMounted(() => {
    globalThis.window?.addEventListener('keydown', handleKeydown);
  });

  onBeforeUnmount(() => {
    globalThis.window?.removeEventListener('keydown', handleKeydown);
  });
}

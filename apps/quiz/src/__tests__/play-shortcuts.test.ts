import { mount } from '@vue/test-utils';
import { defineComponent, ref } from 'vue';

import { describe, expect, it, vi } from 'vitest';

import { usePlayShortcuts } from '../composables/usePlayShortcuts';

function fireKey(
  key: string,
  target: EventTarget = window,
  init: KeyboardEventInit = {},
) {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    key,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe('play and learn keyboard shortcuts', () => {
  it('supports Enter from option buttons, separate ArrowRight next, active guard, and IME skip', () => {
    const active = ref(true);
    const checked = ref(false);
    const selected = ref(false);
    const onSelectOption = vi.fn(() => {
      selected.value = true;
    });
    const onCheck = vi.fn(() => {
      checked.value = true;
    });
    const onAdvance = vi.fn();
    const onNext = vi.fn();
    const onPrevious = vi.fn();

    const Harness = defineComponent({
      setup() {
        usePlayShortcuts({
          active: () => active.value,
          canAdvance: () => checked.value,
          canGoNext: () => true,
          canGoPrevious: () => true,
          getOptionCount: () => 4,
          hasSelection: () => selected.value,
          isChecked: () => checked.value,
          isExamMode: () => false,
          isSubmitting: () => false,
          onAdvance,
          onCheck,
          onNext,
          onPrevious,
          onSelectOption,
        });
      },
      template:
        '<div><button type="button" role="radio" data-testid="opt">A</button><button type="button" data-testid="hint">Hint</button></div>',
    });

    const wrapper = mount(Harness, { attachTo: document.body });
    const optBtn = wrapper.get('[data-testid="opt"]').element;
    const hintBtn = wrapper.get('[data-testid="hint"]').element;

    // Inactive tab pauses all shortcuts.
    active.value = false;
    fireKey('ArrowRight');
    expect(onNext).not.toHaveBeenCalled();

    active.value = true;
    // IME composition skips shortcut handling.
    fireKey('1', window, { isComposing: true });
    expect(onSelectOption).not.toHaveBeenCalled();

    // ArrowRight navigates even when unchecked without invoking onAdvance/submit.
    const nextEv = fireKey('ArrowRight');
    expect(nextEv.defaultPrevented).toBe(true);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onAdvance).not.toHaveBeenCalled();

    const prevEv = fireKey('ArrowLeft');
    expect(prevEv.defaultPrevented).toBe(true);
    expect(onPrevious).toHaveBeenCalledTimes(1);

    // Select via letter key.
    fireKey('a');
    expect(onSelectOption).toHaveBeenCalledWith(0);

    // Enter on unrelated button is ignored.
    fireKey('Enter', hintBtn);
    expect(onCheck).not.toHaveBeenCalled();

    // Enter on focused option button checks answer and prevents native re-click.
    const checkEv = fireKey('Enter', optBtn);
    expect(checkEv.defaultPrevented).toBe(true);
    expect(onCheck).toHaveBeenCalledTimes(1);

    // Second Enter advances after checking.
    fireKey('Enter', optBtn);
    expect(onAdvance).toHaveBeenCalledTimes(1);

    wrapper.unmount();
  });
});

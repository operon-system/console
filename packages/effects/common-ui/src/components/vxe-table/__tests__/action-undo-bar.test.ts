import { mount } from '@vue/test-utils';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { ActionUndoBar } from '..';

describe('actionUndoBar', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders label, undo/dismiss buttons, and progress bar when open', () => {
    const wrapper = mount(ActionUndoBar, {
      props: {
        durationMs: 4000,
        label: '1 marked done',
        open: true,
        resetKey: 1,
      },
    });

    expect(wrapper.find('[data-testid="action-undo-label"]').text()).toBe(
      '1 marked done',
    );
    expect(wrapper.find('[data-testid="action-undo-btn"]').text()).toBe('Undo');
    expect(wrapper.find('[data-testid="action-undo-progress"]').exists()).toBe(
      true,
    );
  });

  it('emits undo and dismiss on click and auto-dismisses after durationMs', async () => {
    vi.useFakeTimers();

    const wrapper = mount(ActionUndoBar, {
      props: {
        durationMs: 3000,
        label: '2 marked done',
        open: true,
        resetKey: 1,
      },
    });

    await wrapper.find('[data-testid="action-undo-btn"]').trigger('click');
    expect(wrapper.emitted('undo')).toHaveLength(1);

    await wrapper.find('[data-testid="action-undo-dismiss"]').trigger('click');
    expect(wrapper.emitted('dismiss')).toHaveLength(1);

    await wrapper.setProps({ resetKey: 2 });
    vi.advanceTimersByTime(2900);
    expect(wrapper.emitted('dismiss')).toHaveLength(1);

    vi.advanceTimersByTime(100);
    expect(wrapper.emitted('dismiss')).toHaveLength(2);
  });

  it('cancels auto-dismiss while loading is true', async () => {
    vi.useFakeTimers();

    const wrapper = mount(ActionUndoBar, {
      props: {
        durationMs: 2000,
        label: '1 marked done',
        loading: false,
        open: true,
        resetKey: 1,
      },
    });

    vi.advanceTimersByTime(1500);
    await wrapper.setProps({ loading: true });
    vi.advanceTimersByTime(2000);
    expect(wrapper.emitted('dismiss')).toBeUndefined();
  });
});

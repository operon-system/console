import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';

import { describe, expect, it, vi } from 'vitest';

import { TableRowActions } from '..';

describe('tableRowActions', () => {
  it('renders trigger, omits hidden items, and stops click propagation', async () => {
    const parentClick = vi.fn();
    const onSave = vi.fn();

    const Host = defineComponent({
      setup() {
        return () =>
          h(
            'div',
            { onClick: parentClick },
            h(TableRowActions, {
              groups: [
                {
                  id: 'ops',
                  items: [
                    {
                      id: 'hidden-op',
                      hidden: true,
                      label: 'Hidden',
                      onSelect: vi.fn(),
                    },
                    {
                      destructive: true,
                      icon: { template: '<svg data-testid="action-icon" />' },
                      id: 'save',
                      label: 'Save',
                      onSelect: onSave,
                    },
                  ],
                },
              ],
              triggerLabel: 'Row actions',
            }),
          );
      },
    });

    const wrapper = mount(Host, { attachTo: document.body });
    const trigger = wrapper.find('[data-testid="table-row-actions-trigger"]');
    expect(trigger.exists()).toBe(true);
    expect(trigger.attributes('aria-label')).toBe('Row actions');

    await trigger.trigger('click');
    expect(parentClick).not.toHaveBeenCalled();

    trigger.element.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        ctrlKey: false,
      }),
    );
    await flushPromises();
    await nextTick();

    const saveItem = document.body.querySelector<HTMLElement>(
      '[data-testid="row-action-save"]',
    );
    expect(saveItem).not.toBeNull();
    expect(saveItem?.dataset.variant).toBe('destructive');
    expect(
      saveItem?.querySelector('[data-testid="action-icon"]'),
    ).not.toBeNull();

    wrapper.unmount();
  });

  it('hides dropdown trigger when all items are hidden', () => {
    const wrapper = mount(TableRowActions, {
      props: {
        groups: [
          {
            id: 'empty',
            items: [
              { id: 'a', hidden: true, label: 'Hidden A', onSelect: vi.fn() },
            ],
          },
        ],
      },
    });

    expect(
      wrapper.find('[data-testid="table-row-actions-trigger"]').exists(),
    ).toBe(false);
  });
});

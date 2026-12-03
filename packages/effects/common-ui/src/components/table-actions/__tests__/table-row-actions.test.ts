import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';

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
                      icon: { template: '<svg data-testid="unused-icon" />' },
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

    const wrapper = mount(Host);
    const trigger = wrapper.find('[data-testid="table-row-actions-trigger"]');
    expect(trigger.exists()).toBe(true);
    expect(trigger.attributes('aria-label')).toBe('Row actions');

    await trigger.trigger('click');
    expect(parentClick).not.toHaveBeenCalled();
    expect(
      document.body.querySelector('[data-testid="unused-icon"]'),
    ).toBeNull();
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

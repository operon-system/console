import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createActionRegistry,
  filterVisibleActionGroups,
  setActionMenuIcons,
  TableRowActions,
  useActionMenuIcons,
} from '..';

describe('tableRowActions', () => {
  afterEach(() => {
    setActionMenuIcons(true);
    document.body.innerHTML = '';
  });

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

  it('supports nested children submenus, custom trigger slot, and testIdPrefix', async () => {
    const onMove = vi.fn();
    const wrapper = mount(TableRowActions, {
      attachTo: document.body,
      props: {
        groups: [
          {
            id: 'g1',
            items: [
              {
                children: [
                  { id: 'ws-2', label: 'Workspace 2', onSelect: onMove },
                ],
                id: 'move',
                label: 'Move',
              },
            ],
          },
        ],
        testIdPrefix: 'sheet-action',
        triggerLabel: 'More',
        triggerSize: 'sm',
        triggerTestId: 'custom-more-btn',
        triggerVariant: 'outline',
      },
      slots: {
        'trigger-content': () => h('span', 'More'),
      },
    });

    const trigger = wrapper.find('[data-testid="custom-more-btn"]');
    expect(trigger.exists()).toBe(true);
    await trigger.trigger('click');
    await flushPromises();
    await nextTick();

    expect(
      document.body.querySelector('[data-testid="sheet-action-move"]'),
    ).not.toBeNull();

    wrapper.unmount();
  });

  it('aligns icon slots across siblings when ON and removes all icons when toggled OFF', async () => {
    const { showMenuIcons } = useActionMenuIcons();
    expect(showMenuIcons.value).toBe(true);

    const wrapper = mount(TableRowActions, {
      attachTo: document.body,
      props: {
        groups: [
          {
            id: 'ops',
            items: [
              {
                icon: { template: '<svg data-testid="edit-svg" />' },
                id: 'edit',
                label: 'Edit',
              },
              {
                id: 'plain',
                label: 'Plain Item',
              },
            ],
          },
        ],
      },
    });

    const trigger = wrapper.find('[data-testid="table-row-actions-trigger"]');
    await trigger.trigger('click');
    await flushPromises();
    await nextTick();

    const editItem = document.body.querySelector(
      '[data-testid="row-action-edit"]',
    );
    const plainItem = document.body.querySelector(
      '[data-testid="row-action-plain"]',
    );
    expect(editItem?.querySelector('[data-testid="edit-svg"]')).not.toBeNull();
    // Sibling without an icon reserves a matching empty 16px slot for alignment
    expect(plainItem?.querySelector('span[aria-hidden="true"]')).not.toBeNull();

    setActionMenuIcons(false);
    await nextTick();
    expect(showMenuIcons.value).toBe(false);
    expect(editItem?.querySelector('[data-testid="edit-svg"]')).toBeNull();
    expect(editItem?.querySelector('span[aria-hidden="true"]')).toBeNull();
    expect(plainItem?.querySelector('span[aria-hidden="true"]')).toBeNull();

    wrapper.unmount();
  });

  it('resolves action registry definitions by surface and scope', () => {
    const onRun = vi.fn();
    const registry = createActionRegistry<
      { id: string },
      { run: (id: string) => void },
      'bulk' | 'context-menu' | 'sheet'
    >({
      definitions: [
        {
          group: 'primary',
          icon: { template: '<svg />' },
          id: 'single-only',
          label: ({ targets }) => `Single ${targets[0]?.id ?? ''}`,
          onSelect: ({ executor, targets }) => {
            if (targets[0]) executor.run(targets[0].id);
          },
          scope: 'single',
          surfaces: ['context-menu', 'bulk'],
        },
        {
          group: 'danger',
          id: 'bulk-any',
          label: 'Bulk Any',
          surfaces: ['bulk'],
        },
      ],
      groups: ['primary', 'danger'],
    });

    const singleCtx = registry.resolveGroups({
      executor: { run: onRun },
      surface: 'context-menu',
      targets: [{ id: 'p1' }],
    });
    expect(singleCtx).toHaveLength(1);
    expect(singleCtx[0]?.items[0]?.hidden).toBe(false);
    expect(singleCtx[0]?.items[0]?.label).toBe('Single p1');

    const bulkMulti = registry.resolveGroups({
      executor: { run: onRun },
      surface: 'bulk',
      targets: [{ id: 'p1' }, { id: 'p2' }],
    });
    expect(bulkMulti[0]?.items[0]?.hidden).toBe(true);
    expect(bulkMulti[1]?.items[0]?.hidden).toBe(false);

    const filtered = filterVisibleActionGroups([
      {
        id: 'empty-sub',
        items: [
          {
            children: [{ hidden: true, id: 'c1', label: 'Hidden Child' }],
            id: 'parent',
            label: 'Empty Parent',
          },
        ],
      },
      {
        id: 'kept',
        items: [{ id: 'ok', label: 'Keep' }],
      },
    ]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.id).toBe('kept');
  });
});

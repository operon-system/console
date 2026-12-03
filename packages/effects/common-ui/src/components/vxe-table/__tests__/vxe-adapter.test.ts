import type { VNode } from 'vue';

import { flushPromises, mount } from '@vue/test-utils';
import { createApp, h, isVNode, nextTick } from 'vue';

import { describe, expect, it, vi } from 'vitest';
import { VxeUI } from 'vxe-pc-ui';

import {
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  setupOperonVxeTable,
  syncOperonVxeLocale,
  syncOperonVxeTheme,
} from '..';

function firstVNode(nodes: unknown): undefined | VNode {
  const first = Array.isArray(nodes) ? nodes[0] : nodes;
  return isVNode(first) ? first : undefined;
}

describe('operon vxe-table shadcn-vue adapter', () => {
  it('registers all shadcn renderers, theme, locale, low zIndex, and left align on setup', () => {
    const app = createApp({ template: '<div />' });
    setupOperonVxeTable(app, { dark: true, locale: 'vi-VN' });

    const expectedRenderers = [
      'ShadcnInput',
      'ShadcnSelect',
      'ShadcnSwitch',
      'ShadcnBadge',
      'ShadcnButton',
    ];

    for (const name of expectedRenderers) {
      expect(VxeUI.renderer.get(name)).toBeTruthy();
    }

    const config = VxeUI.getConfig();
    expect(config.zIndex).toBe(30);
    expect(config.table?.align).toBe('left');
    expect(config.table?.headerAlign).toBe('left');
    expect(config.table?.editConfig).toMatchObject({
      showAsterisk: false,
      showIcon: false,
    });

    syncOperonVxeTheme(false);
    syncOperonVxeLocale('en-US');
    expect(VxeUI.getTheme()).toBe('light');
    expect(VxeUI.getLanguage()).toBe('en-US');
  });

  it('prevents event.clearEdit and event.clearActived when clicking inside Reka/shadcn portals', () => {
    const app = createApp({ template: '<div />' });
    setupOperonVxeTable(app);

    const portalWrapper = document.createElement('div');
    portalWrapper.dataset.rekaPopperContentWrapper = '';
    const portalItem = document.createElement('div');
    portalItem.setAttribute('role', 'option');
    portalWrapper.append(portalItem);
    document.body.append(portalWrapper);

    const outsideButton = document.createElement('button');
    document.body.append(outsideButton);

    const clearEditHandlers = VxeUI.interceptor.get('event.clearEdit');
    const clearActivedHandlers = VxeUI.interceptor.get('event.clearActived');

    expect(clearEditHandlers.length).toBeGreaterThan(0);
    expect(clearActivedHandlers.length).toBeGreaterThan(0);

    const insideEvent = new MouseEvent('mousedown', { bubbles: true });
    Object.defineProperty(insideEvent, 'target', { value: portalItem });

    const outsideEvent = new MouseEvent('mousedown', { bubbles: true });
    Object.defineProperty(outsideEvent, 'target', { value: outsideButton });

    const clearEditBlocked = clearEditHandlers.some(
      (fn) => fn({ $event: insideEvent } as never) === false,
    );
    const clearEditOutside = clearEditHandlers.every(
      (fn) => fn({ $event: outsideEvent } as never) !== false,
    );
    const clearActivedBlocked = clearActivedHandlers.some(
      (fn) => fn({ $event: insideEvent } as never) === false,
    );

    expect(clearEditBlocked).toBe(true);
    expect(clearEditOutside).toBe(true);
    expect(clearActivedBlocked).toBe(true);

    portalWrapper.remove();
    outsideButton.remove();
  });

  it('updates row values through ShadcnInput and ShadcnSelect renderers and emits button events', () => {
    const app = createApp({ template: '<div />' });
    setupOperonVxeTable(app);

    const onInputChange = vi.fn();
    const onButtonClick = vi.fn();

    const row: Record<string, any> = {
      concurrency: 10,
      name: 'Alpha',
      region: 'us-east',
    };

    const inputRenderer = VxeUI.renderer.get('ShadcnInput');
    const inputNodes = inputRenderer?.renderTableEdit?.(
      { events: { change: onInputChange }, name: 'ShadcnInput' } as never,
      { column: { field: 'name' }, row } as never,
    );
    const inputVNode = firstVNode(inputNodes);
    inputVNode?.props?.['onUpdate:modelValue']?.('Beta');

    expect(row.name).toBe('Beta');
    expect(onInputChange).toHaveBeenCalledWith(
      expect.objectContaining({ row }),
    );

    const numericNodes = inputRenderer?.renderTableEdit?.(
      { name: 'ShadcnInput', props: { type: 'number' } } as never,
      { column: { field: 'concurrency' }, row } as never,
    );
    const numericVNode = firstVNode(numericNodes);
    numericVNode?.props?.['onUpdate:modelValue']?.('24');
    expect(row.concurrency).toBe(24);

    const actionsRenderer = VxeUI.renderer.get('ShadcnRowActions');
    const actionNodes = actionsRenderer?.renderTableDefault?.(
      {
        name: 'ShadcnRowActions',
        props: {
          resolveGroups: () => [
            {
              id: 'ops',
              items: [{ id: 'save', label: 'Save', onSelect: vi.fn() }],
            },
          ],
        },
      } as never,
      { column: { field: 'actions' }, row } as never,
    );
    expect(firstVNode(actionNodes)).toBeTruthy();

    const selectRenderer = VxeUI.renderer.get('ShadcnSelect');
    const selectNodes = selectRenderer?.renderTableEdit?.(
      {
        name: 'ShadcnSelect',
        options: [
          { label: 'US East', value: 'us-east' },
          { label: 'EU West', value: 'eu-west' },
        ],
      } as never,
      { column: { field: 'region' }, row } as never,
    );
    const selectVNode = firstVNode(selectNodes);
    selectVNode?.props?.['onUpdate:modelValue']?.('eu-west');
    expect(row.region).toBe('eu-west');

    const buttonRenderer = VxeUI.renderer.get('ShadcnButton');
    const buttonNodes = buttonRenderer?.renderTableDefault?.(
      {
        events: { click: onButtonClick },
        name: 'ShadcnButton',
        props: { label: 'Remove' },
      } as never,
      { column: { field: 'actions' }, row } as never,
    );
    const buttonVNode = firstVNode(buttonNodes);
    buttonVNode?.props?.onClick?.(new MouseEvent('click'));
    expect(onButtonClick).toHaveBeenCalledTimes(1);
  });

  it('mounts OperonVxeGrid with toolbar and pagination slots', async () => {
    const onRefresh = vi.fn();
    const wrapper = mount(OperonVxeGrid, {
      global: {
        plugins: [
          {
            install(testApp) {
              setupOperonVxeTable(testApp);
            },
          },
        ],
      },
      props: {
        options: {
          columns: [{ field: 'name', title: 'Name' }],
          data: [{ id: '1', name: 'Node 1' }],
          loading: true,
        },
      },
      slots: {
        pagination: () =>
          h(OperonVxePagination, { currentPage: 1, pageSize: 5, total: 12 }),
        toolbar: () =>
          h(OperonVxeToolbar, {
            bulkActions: [
              {
                id: 'bulk-ops',
                items: [{ id: 'enable', label: 'Enable', onSelect: vi.fn() }],
              },
            ],
            bulkLabel: 'Actions',
            columns: [{ field: 'name', title: 'Name', visible: true }],
            filterFields: [
              {
                columnId: 'tier',
                options: [{ label: 'Pro', value: 'pro' }],
                title: 'Tier',
              },
            ],
            infiniteScroll: true,
            onExportCsv: vi.fn(),
            onRefresh,
            onToggleInfiniteScroll: vi.fn(),
            onToggleMaximize: vi.fn(),
            searchValue: '',
            selectedCount: 2,
            selectedFilters: { tier: ['pro'] },
          }),
      },
    });

    await nextTick();
    await flushPromises();
    const grid = (wrapper.vm as { getGrid: () => any }).getGrid();
    await grid?.loadData([{ id: '1', name: 'Node 1' }]);
    await nextTick();

    expect(wrapper.find('.operon-vxe-grid').exists()).toBe(true);
    expect(wrapper.find('.operon-vxe-grid--surface').exists()).toBe(true);
    expect(wrapper.find('[data-testid="vxe-grid-loading"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-testid="vxe-toolbar-refresh"]').text()).toBe('');
    expect(wrapper.find('[data-testid="vxe-toolbar-export"]').text()).toBe('');
    expect(wrapper.find('[data-testid="vxe-toolbar-maximize"]').text()).toBe(
      '',
    );
    expect(wrapper.find('[data-testid="vxe-toolbar-columns"]').text()).toBe('');
    expect(
      wrapper.find('[data-testid="vxe-toolbar-infinite-scroll"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="data-table-filter-trigger"]').exists(),
    ).toBe(true);
    const bulkTrigger = wrapper.find('[data-testid="vxe-bulk-trigger"]');
    expect(bulkTrigger.exists()).toBe(true);
    expect(bulkTrigger.classes()).not.toContain('bg-primary/5');
    expect(
      wrapper.find('[data-testid="data-table-active-filters"]').exists(),
    ).toBe(true);
    expect(wrapper.find('input').exists()).toBe(true);
    expect(grid?.getTableData().fullData).toEqual([
      expect.objectContaining({ id: '1', name: 'Node 1' }),
    ]);
  });
});

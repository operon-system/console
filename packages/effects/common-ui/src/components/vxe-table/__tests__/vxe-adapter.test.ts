import type { VNode } from 'vue';

import type { OperonVxeGridExpose } from '..';

import { flushPromises, mount } from '@vue/test-utils';
import { createApp, defineComponent, h, isVNode, nextTick, ref } from 'vue';

import { describe, expect, it, vi } from 'vitest';
import { VxeUI } from 'vxe-pc-ui';

import {
  attachVxeCheckboxHeaderBinding,
  createClientVxeFetcher,
  isInteractiveVxeCellTarget,
  OperonVxeCard,
  OperonVxeFooterMetrics,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  readVxeCellText,
  resolveVxeContextMenuBinding,
  setupOperonVxeTable,
  syncOperonVxeLocale,
  syncOperonVxeTheme,
  useOperonVxeTable,
  useVxeContextMenu,
} from '..';
import {
  setActionMenuIcons,
  TableRowActions,
  useActionMenuIcons,
} from '../../table-actions';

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
      'ShadcnRowActions',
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

  it('updates row values through ShadcnInput and ShadcnSelect renderers', () => {
    const app = createApp({ template: '<div />' });
    setupOperonVxeTable(app);

    const onInputChange = vi.fn();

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
    expect(wrapper.find('thead').exists()).toBe(true);
    expect(wrapper.find('[data-testid="vxe-grid-loading"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('tbody')?.text()).toContain('Node 1');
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

    // Open DropdownMenu bulk menu & verify children submenu + Esc clear
    bulkTrigger.element.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 }),
    );
    (bulkTrigger.element as HTMLElement).click();
    await nextTick();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="vxe-bulk-enable"]'),
    ).not.toBeNull();
    expect(
      wrapper.find('[data-testid="data-table-active-filters"]').exists(),
    ).toBe(true);
    expect(wrapper.find('input').exists()).toBe(true);
    expect(grid?.getTableData().fullData).toEqual([
      expect.objectContaining({ id: '1', name: 'Node 1' }),
    ]);
    wrapper.unmount();
  });

  it('drops stale loadMore/loadPage responses and emits keydownEnd only for Delete/Backspace', async () => {
    let resolvePage2!: (value: {
      items: { id: string }[];
      total: number;
    }) => void;
    const fetchPage = vi.fn(({ keyword, page }) => {
      if (keyword === 'fresh') {
        return Promise.resolve({ items: [{ id: 'fresh-1' }], total: 1 });
      }
      if (page === 2) {
        return new Promise<{ items: { id: string }[]; total: number }>(
          (resolve) => {
            resolvePage2 = resolve;
          },
        );
      }
      return Promise.resolve({ items: [{ id: 'init-1' }], total: 2 });
    });

    const onKeydownEnd = vi.fn();
    let table!: ReturnType<typeof useOperonVxeTable<{ id: string }>>;

    const wrapper = mount(
      defineComponent({
        setup() {
          const gridRef = ref(null);
          table = useOperonVxeTable({
            autoFetch: false,
            columns: [{ field: 'id', title: 'ID' }],
            createGridOptions: ({ data }) => ({
              columns: [{ field: 'id', title: 'ID' }],
              data,
              rowConfig: { keyField: 'id' },
            }),
            defaultPageSize: 1,
            fetchPage,
            gridRef,
          });
          return () =>
            h(OperonVxeGrid, {
              onKeydownEnd,
              options: table.gridOptions.value as never,
              ref: gridRef,
            });
        },
      }),
      {
        global: {
          plugins: [{ install: (testApp) => setupOperonVxeTable(testApp) }],
        },
      },
    );

    await table.loadPage();
    expect(table.gridOptions.value.data).toEqual([{ id: 'init-1' }]);

    const loadMorePromise = table.loadMore();
    table.setSearchQuery('fresh');
    await flushPromises();
    expect(table.gridOptions.value.data).toEqual([{ id: 'fresh-1' }]);

    resolvePage2({ items: [{ id: 'stale-2' }], total: 2 });
    await loadMorePromise;
    expect(table.gridOptions.value.data).toEqual([{ id: 'fresh-1' }]);

    const vxeGrid = wrapper.findComponent({ name: 'VxeGrid' });
    vxeGrid.vm.$emit('keydown-end', {
      $event: new KeyboardEvent('keydown', { key: 'ArrowDown' }),
    });
    expect(onKeydownEnd).not.toHaveBeenCalled();
    vxeGrid.vm.$emit('keydown-end', {
      $event: new KeyboardEvent('keydown', { key: 'Delete' }),
    });
    expect(onKeydownEnd).toHaveBeenCalledTimes(1);
  });

  it('registers Shadcn context menu binding via useVxeContextMenu when enabled', () => {
    const onSave = vi.fn();

    const ctx = useVxeContextMenu<{ id: string }>({
      resolveActions: (row) => [
        {
          id: 'ops',
          items: [
            { id: 'save', label: `Save ${row.id}`, onSelect: onSave },
            { hidden: true, id: 'secret', label: 'Hidden' },
          ],
        },
      ],
    });

    expect(ctx.enabled.value).toBe(true);
    expect(ctx.menuConfig.value).toMatchObject({ enabled: true });
    expect(Object.keys(ctx.menuConfig.value)).toEqual(['enabled']);

    ctx.toggle();
    expect(ctx.enabled.value).toBe(false);
    expect(ctx.menuConfig.value.enabled).toBe(false);
    const disabledBinding = resolveVxeContextMenuBinding<{ id: string }>(
      ctx.menuConfig.value,
    );
    expect(disabledBinding?.enabled.value).toBe(false);

    ctx.toggle();
    expect(ctx.enabled.value).toBe(true);
    expect(ctx.menuConfig.value).toMatchObject({ enabled: true });
    expect(Object.keys(ctx.menuConfig.value)).toEqual(['enabled']);

    const enabledBinding = resolveVxeContextMenuBinding<{ id: string }>(
      ctx.menuConfig.value,
    );
    expect(enabledBinding?.enabled.value).toBe(true);
    const clonedBinding = resolveVxeContextMenuBinding<{ id: string }>({
      ...ctx.menuConfig.value,
    });
    expect(clonedBinding?.enabled.value).toBe(true);
    const resolved = enabledBinding?.resolveActions({ id: '42' }) ?? [];
    expect(resolved[0]?.items[0]?.label).toBe('Save 42');
    resolved[0]?.items[0]?.onSelect?.();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('clamps out-of-range pages and sorts across all pages in createClientVxeFetcher', async () => {
    const rows = [
      { id: '1', score: 20, tag: 'b' },
      { id: '2', score: 5, tag: 'a' },
      { id: '3', score: 100, tag: 'c' },
    ];
    const fetcher = createClientVxeFetcher({
      getSource: () => rows,
      sortExtractors: {
        score: (r) => r.score,
      },
    });

    const sortedPage1 = await fetcher({
      filters: {},
      keyword: '',
      page: 1,
      pageSize: 2,
      sortBy: 'score',
      sortOrder: 'desc',
    });
    expect(sortedPage1.items.map((r) => r.id)).toEqual(['3', '1']);
    expect(sortedPage1.total).toBe(3);

    const clampedPage = await fetcher({
      filters: {},
      keyword: '',
      page: 9,
      pageSize: 2,
      sortBy: 'score',
      sortOrder: 'asc',
    });
    expect(clampedPage.items.map((r) => r.id)).toEqual(['3']);
  });

  it('supports multi-value array facetExtractors and deduplicated facetCounts', async () => {
    const rows = [
      { id: '1', tags: ['vip', 'sea', 'vip'] },
      { id: '2', tags: ['sea'] },
      { id: '3', tags: [] as string[] },
    ];
    const fetcher = createClientVxeFetcher({
      facetExtractors: {
        tags: (r) => (r.tags.length > 0 ? r.tags : ['__none__']),
      },
      getSource: () => rows,
    });

    const initial = await fetcher({
      filters: {},
      keyword: '',
      page: 1,
      pageSize: 10,
    });
    expect(initial.facetCounts?.tags?.get('vip')).toBe(1);
    expect(initial.facetCounts?.tags?.get('sea')).toBe(2);
    expect(initial.facetCounts?.tags?.get('__none__')).toBe(1);

    const vipOnly = await fetcher({
      filters: { tags: ['vip'] },
      keyword: '',
      page: 1,
      pageSize: 10,
    });
    expect(vipOnly.items.map((r) => r.id)).toEqual(['1']);
  });

  it('preserves selection across silentRefresh during stale loadPage and retains infiniteScroll window', async () => {
    let resolveSlowLoad!: (v: {
      items: { id: string }[];
      total: number;
    }) => void;
    let callCount = 0;
    const fetchPage = vi.fn(({ page, pageSize }) => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise<{ items: { id: string }[]; total: number }>(
          (resolve) => {
            resolveSlowLoad = resolve;
          },
        );
      }
      const all = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      const start = (page - 1) * pageSize;
      return Promise.resolve({
        items: all.slice(start, start + pageSize),
        total: all.length,
      });
    });

    let table!: ReturnType<typeof useOperonVxeTable<{ id: string }>>;
    const wrapper = mount(
      defineComponent({
        setup() {
          const gridRef = ref(null);
          table = useOperonVxeTable({
            autoFetch: false,
            columns: [{ field: 'id', title: 'ID' }],
            createGridOptions: ({ data }) => ({
              columns: [
                { type: 'checkbox', width: 40 },
                { field: 'id', title: 'ID' },
              ],
              data,
              rowConfig: { keyField: 'id' },
            }),
            defaultInfiniteScroll: true,
            defaultPageSize: 1,
            fetchPage,
            gridRef,
          });
          return () =>
            h(OperonVxeGrid, {
              onCheckboxChange: table.onCheckboxChange,
              options: table.gridOptions.value as never,
              ref: gridRef,
            });
        },
      }),
      {
        global: {
          plugins: [{ install: (testApp) => setupOperonVxeTable(testApp) }],
        },
      },
    );

    const slowPromise = table.loadPage();
    table.selectedRows.value = [{ id: 'a' }];
    const silentPromise = table.silentRefresh();
    await flushPromises();
    resolveSlowLoad({ items: [{ id: 'stale' }], total: 1 });
    await Promise.all([slowPromise, silentPromise]);

    expect(table.selectedRows.value.map((r) => r.id)).toEqual(['a']);

    await table.loadMore();
    expect(table.gridOptions.value.data?.map((r) => r.id)).toEqual(['a', 'b']);

    await table.silentRefresh();
    expect(table.gridOptions.value.data?.map((r) => r.id)).toEqual(['a', 'b']);

    wrapper.unmount();
  });

  it('persists fixed left/right columns and emits icon toggles from OperonVxeToolbar', async () => {
    const store = new Map<string, string>();
    const originalStorageDescriptor = Object.getOwnPropertyDescriptor(
      window,
      'localStorage',
    );
    const memoryStorage = {
      clear: () => store.clear(),
      getItem: (key: string) => store.get(key) ?? null,
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() {
        return store.size;
      },
      removeItem: (key: string) => store.delete(key),
      setItem: (key: string, value: string) => store.set(key, String(value)),
    };
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: memoryStorage,
    });
    const storageKey = 'test-vxe-fixed-columns';

    try {
      const onReorderColumns = vi.fn();
      const onToggleColumn = vi.fn();
      const onToggleColumnFixed = vi.fn();
      const toolbarWrapper = mount(OperonVxeToolbar, {
        attachTo: document.body,
        props: {
          columns: [
            { field: 'name', fixed: 'left', title: 'Profile', visible: true },
            { field: 'status', fixed: null, title: 'Status', visible: true },
            { field: 'notes', fixed: null, title: 'Notes', visible: false },
            {
              field: 'actions',
              fixed: 'right',
              hideable: false,
              title: 'Actions',
              visible: true,
            },
          ],
          onReorderColumns,
          onToggleColumn,
          onToggleColumnFixed,
        },
      });

      await toolbarWrapper
        .find('[data-testid="vxe-toolbar-columns"]')
        .trigger('click');
      await flushPromises();

      const nameCheckbox = document.body.querySelector(
        '[data-testid="vxe-column-toggle-name"]',
      ) as HTMLElement | null;
      const notesCheckbox = document.body.querySelector(
        '[data-testid="vxe-column-toggle-notes"]',
      ) as HTMLElement | null;
      expect(nameCheckbox?.dataset.state).toBe('checked');
      expect(notesCheckbox?.dataset.state).toBe('unchecked');

      const moveDownBtn = document.body.querySelector(
        '[data-testid="vxe-column-move-down-name"]',
      ) as HTMLButtonElement | null;
      const moveUpBtn = document.body.querySelector(
        '[data-testid="vxe-column-move-up-status"]',
      ) as HTMLButtonElement | null;
      moveDownBtn?.click();
      moveUpBtn?.click();

      const unpinLeftBtn = document.body.querySelector(
        '[data-testid="vxe-column-fix-left-name"]',
      ) as HTMLButtonElement | null;
      const pinRightBtn = document.body.querySelector(
        '[data-testid="vxe-column-fix-right-status"]',
      ) as HTMLButtonElement | null;
      const disabledPinBtn = document.body.querySelector(
        '[data-testid="vxe-column-fix-left-notes"]',
      ) as HTMLButtonElement | null;

      expect(unpinLeftBtn?.getAttribute('aria-pressed')).toBe('true');
      expect(pinRightBtn?.getAttribute('aria-pressed')).toBe('false');
      expect(disabledPinBtn?.disabled).toBe(true);

      unpinLeftBtn?.click();
      pinRightBtn?.click();
      await nextTick();

      expect(onReorderColumns).toHaveBeenNthCalledWith(1, [
        'status',
        'name',
        'notes',
        'actions',
      ]);
      expect(onReorderColumns).toHaveBeenNthCalledWith(2, [
        'status',
        'name',
        'notes',
        'actions',
      ]);
      expect(onToggleColumnFixed).toHaveBeenNthCalledWith(1, 'name', null);
      expect(onToggleColumnFixed).toHaveBeenNthCalledWith(2, 'status', 'right');
      toolbarWrapper.unmount();

      const fetchPage = vi.fn(async () => ({
        items: [{ actions: 'op', id: '1', name: 'A', status: 'ok' }],
        total: 1,
      }));

      let table!: ReturnType<
        typeof useOperonVxeTable<{
          actions: string;
          id: string;
          name: string;
          status: string;
        }>
      >;

      const tableWrapper = mount(
        defineComponent({
          setup() {
            const gridRef = ref(null);
            table = useOperonVxeTable({
              autoFetch: false,
              columns: [
                { field: 'name', title: 'Name' },
                { field: 'status', title: 'Status' },
                { field: 'actions', hideable: false, title: 'Actions' },
              ],
              createGridOptions: ({ data }) => ({
                columns: [
                  { field: 'name', title: 'Name' },
                  { field: 'status', title: 'Status' },
                  { field: 'actions', title: 'Actions' },
                ],
                data,
                rowConfig: { keyField: 'id' },
              }),
              defaultColumnFixed: { actions: 'right' },
              defaultColumnVisibility: { status: false },
              fetchPage,
              gridRef,
              storageKey,
            });
            return () =>
              h(OperonVxeGrid, {
                options: table.gridOptions.value as never,
                ref: gridRef,
              });
          },
        }),
        {
          global: {
            plugins: [{ install: (testApp) => setupOperonVxeTable(testApp) }],
          },
        },
      );

      await flushPromises();
      await table.loadPage();
      expect(table.toolbarColumns.value).toEqual([
        {
          field: 'name',
          fixed: null,
          hideable: undefined,
          title: 'Name',
          visible: true,
        },
        {
          field: 'status',
          fixed: null,
          hideable: undefined,
          title: 'Status',
          visible: false,
        },
        {
          field: 'actions',
          fixed: 'right',
          hideable: false,
          title: 'Actions',
          visible: true,
        },
      ]);

      await table.toggleColumnFixed('name', 'left');
      await table.toggleColumnFixed('actions', null);
      table.reorderColumns(['actions', 'status', 'name']);
      await nextTick();

      expect(
        table.gridOptions.value.columns
          ?.filter((col) => col.field)
          .map((col) => [col.field, col.visible, col.fixed]),
      ).toEqual([
        ['actions', true, undefined],
        ['status', false, undefined],
        ['name', true, 'left'],
      ]);
      expect(table.hasCustomColumnOrder.value).toBe(true);

      const persisted = JSON.parse(store.get(storageKey) || '{}');
      expect(persisted.columnFixed).toEqual({ actions: null, name: 'left' });
      expect(persisted.columnOrder).toEqual(['actions', 'status', 'name']);

      await table.resetColumns();
      await nextTick();
      expect(table.hasCustomColumnOrder.value).toBe(false);
      expect(
        table.toolbarColumns.value.map((col) => [
          col.field,
          col.fixed,
          col.visible,
        ]),
      ).toEqual([
        ['name', null, true],
        ['status', null, false],
        ['actions', 'right', true],
      ]);

      tableWrapper.unmount();
    } finally {
      if (originalStorageDescriptor) {
        Object.defineProperty(
          window,
          'localStorage',
          originalStorageDescriptor,
        );
      }
    }
  });

  it('promotes sole remaining fixed-width column to flexible minWidth when other columns are hidden', async () => {
    const gridRef = ref(null);
    const table = useOperonVxeTable({
      autoFetch: false,
      columns: [
        { field: 'name', title: 'Name' },
        { field: 'status', title: 'Status' },
        { field: 'actions', hideable: false, title: 'Actions' },
      ],
      createGridOptions: ({ data }) => ({
        columns: [
          { type: 'checkbox', width: 42 },
          { field: 'name', minWidth: 180, title: 'Name' },
          { field: 'status', title: 'Status', width: 112 },
          { field: 'actions', title: 'Actions', width: 140 },
        ],
        data,
      }),
      defaultColumnVisibility: { name: false, status: false },
      fetchPage: vi.fn(async () => ({ items: [], total: 0 })),
      gridRef,
    });

    // Only actions remains visible -> promoted from width: 140 to minWidth: 140
    const cols1 = table.gridOptions.value.columns ?? [];
    expect(cols1.find((c) => c.field === 'actions')).toMatchObject({
      minWidth: 140,
      visible: true,
      width: undefined,
    });

    // Enable status (width: 112) while name stays hidden -> status becomes fluid, actions stays 140px
    await table.toggleColumn('status', true);
    const cols2 = table.gridOptions.value.columns ?? [];
    expect(cols2.find((c) => c.field === 'status')).toMatchObject({
      minWidth: 112,
      visible: true,
      width: undefined,
    });
    expect(cols2.find((c) => c.field === 'actions')).toMatchObject({
      visible: true,
      width: 140,
    });

    // Enable name (already minWidth: 180) -> status & actions keep original fixed widths
    await table.toggleColumn('name', true);
    const cols3 = table.gridOptions.value.columns ?? [];
    expect(cols3.find((c) => c.field === 'status')?.width).toBe(112);
    expect(cols3.find((c) => c.field === 'actions')?.width).toBe(140);
  });

  it('supports check and uncheck all hideable columns from OperonVxeToolbar', async () => {
    const onToggleColumn = vi.fn();
    const partialWrapper = mount(OperonVxeToolbar, {
      attachTo: document.body,
      props: {
        columns: [
          { field: 'name', fixed: 'left', title: 'Profile', visible: true },
          { field: 'status', fixed: null, title: 'Status', visible: false },
          {
            field: 'actions',
            fixed: 'right',
            hideable: false,
            title: 'Actions',
            visible: true,
          },
        ],
        onToggleColumn,
      },
    });

    await partialWrapper
      .find('[data-testid="vxe-toolbar-columns"]')
      .trigger('click');
    await flushPromises();

    const toggleAllBtn = document.body.querySelector(
      '[data-testid="vxe-column-toggle-all"]',
    ) as HTMLButtonElement | null;
    expect(toggleAllBtn?.dataset.state).toBe('indeterminate');

    toggleAllBtn?.click();
    await nextTick();
    expect(onToggleColumn).toHaveBeenCalledTimes(1);
    expect(onToggleColumn).toHaveBeenLastCalledWith('status', true);
    partialWrapper.unmount();

    onToggleColumn.mockClear();
    const allVisibleWrapper = mount(OperonVxeToolbar, {
      attachTo: document.body,
      props: {
        columns: [
          { field: 'name', fixed: null, title: 'Profile', visible: true },
          { field: 'status', fixed: null, title: 'Status', visible: true },
          {
            field: 'actions',
            fixed: 'right',
            hideable: false,
            title: 'Actions',
            visible: true,
          },
        ],
        onToggleColumn,
      },
    });

    await allVisibleWrapper
      .find('[data-testid="vxe-toolbar-columns"]')
      .trigger('click');
    await flushPromises();

    const uncheckAllBtn = document.body.querySelector(
      '[data-testid="vxe-column-toggle-all"]',
    ) as HTMLButtonElement | null;
    expect(uncheckAllBtn?.dataset.state).toBe('checked');

    uncheckAllBtn?.click();
    await nextTick();
    expect(onToggleColumn).toHaveBeenCalledTimes(2);
    expect(onToggleColumn).toHaveBeenNthCalledWith(1, 'name', false);
    expect(onToggleColumn).toHaveBeenNthCalledWith(2, 'status', false);
    allVisibleWrapper.unmount();
  });

  it('injects checkbox column and range + shift selection into grids lacking explicit checkbox definitions', async () => {
    let tableState!: ReturnType<
      typeof useOperonVxeTable<{ id: string; name: string }>
    >;
    const wrapper = mount(
      defineComponent({
        setup() {
          const gridRef = ref(null);
          tableState = useOperonVxeTable<{ id: string; name: string }>({
            columns: [{ field: 'name', title: 'Name' }],
            createGridOptions: (ctx) => ({
              columns: [{ field: 'name', title: 'Name' }],
              data: ctx.data,
            }),
            fetchPage: async () => ({
              items: [{ id: '1', name: 'Row 1' }],
              total: 1,
            }),
            gridRef,
          });
          return () => h('div');
        },
      }),
    );

    await flushPromises();
    expect(tableState.gridOptions.value.columns?.[0]).toMatchObject({
      type: 'checkbox',
    });
    expect(tableState.gridOptions.value.checkboxConfig).toMatchObject({
      highlight: true,
      isShiftKey: true,
      range: true,
    });
    wrapper.unmount();
  });

  it('opens Shadcn DropdownMenu with ActionMenuItems at right-click coordinates and syncs with showMenuIcons', async () => {
    setActionMenuIcons(true);
    const onEdit = vi.fn();
    const IconStub = { template: '<svg data-testid="ctx-icon" />' };
    let tableState!: ReturnType<
      typeof useOperonVxeTable<{ id: string; name: string }>
    >;
    const sourceRows = ref([{ id: 'row-1', name: 'Alpha' }]);

    const wrapper = mount(
      defineComponent({
        setup() {
          const gridRef = ref(null);
          tableState = useOperonVxeTable<{ id: string; name: string }>({
            autoFetch: false,
            columns: [{ field: 'name', title: 'Name' }],
            createGridOptions: ({ data }) => ({
              columns: [{ field: 'name', title: 'Name' }],
              data,
              rowConfig: { keyField: 'id' },
            }),
            defaultContextMenu: true,
            fetchPage: async () => ({
              items: sourceRows.value,
              total: sourceRows.value.length,
            }),
            gridRef,
            resolveRowActions: ({ row }) => [
              {
                id: 'primary',
                items: [
                  {
                    icon: IconStub,
                    id: 'edit',
                    label: `Edit ${row.name}`,
                    onSelect: () => onEdit(row.id),
                  },
                  {
                    children: [
                      { icon: IconStub, id: 'ws-2', label: 'Team WS' },
                    ],
                    id: 'move',
                    label: 'Move',
                  },
                ],
              },
              {
                id: 'danger',
                items: [
                  {
                    destructive: true,
                    icon: IconStub,
                    id: 'delete',
                    label: 'Delete',
                  },
                ],
              },
            ],
          });
          return () =>
            h(
              OperonVxeGrid,
              {
                options: tableState.gridOptions.value as never,
                ref: gridRef,
              },
              {
                empty: () =>
                  h('div', { 'data-testid': 'custom-empty' }, 'No rows'),
              },
            );
        },
      }),
      {
        attachTo: document.body,
        global: {
          plugins: [{ install: (testApp) => setupOperonVxeTable(testApp) }],
        },
      },
    );

    await tableState.loadPage();
    await flushPromises();
    await nextTick();

    const bodyCell = wrapper.find('tr.vxe-body--row td');
    expect(bodyCell.exists()).toBe(true);

    const ctxEvent = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 160,
      clientY: 95,
    });
    bodyCell.element.dispatchEvent(ctxEvent);
    await flushPromises();
    await nextTick();

    expect(ctxEvent.defaultPrevented).toBe(true);
    // Built-in vxe DOM context menu must never mount
    expect(
      document.body.querySelector('.vxe-table--context-menu-wrapper'),
    ).toBeNull();

    const anchor = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-menu-anchor"]',
    );
    expect(anchor).not.toBeNull();
    expect(anchor?.parentElement).toBe(document.body);
    expect(anchor?.getAttribute('style')).toContain('left: 160px');
    expect(anchor?.getAttribute('style')).toContain('top: 95px');

    const content = document.body.querySelector(
      '[data-testid="vxe-context-menu-content"]',
    );
    expect(content).not.toBeNull();

    const editItem = content?.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-edit"]',
    );
    const moveItem = content?.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-move"]',
    );
    const deleteItem = content?.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-delete"]',
    );
    expect(editItem?.textContent).toContain('Edit Alpha');
    expect(editItem?.querySelector('[data-testid="ctx-icon"]')).not.toBeNull();
    // Sibling without icon preserves alignment spacer when menu icons are ON
    expect(moveItem?.querySelector('span[aria-hidden="true"]')).not.toBeNull();
    expect(deleteItem?.dataset.variant).toBe('destructive');

    // Turning menu icons OFF hides all icons inside the opened context menu too
    setActionMenuIcons(false);
    await nextTick();
    expect(editItem?.querySelector('[data-testid="ctx-icon"]')).toBeNull();
    expect(moveItem?.querySelector('span[aria-hidden="true"]')).toBeNull();

    editItem?.click();
    await flushPromises();
    expect(onEdit).toHaveBeenCalledWith('row-1');

    // Second right-click while already open remounts menu cleanly at new coordinates
    bodyCell.element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 320,
        clientY: 210,
      }),
    );
    await flushPromises();
    await nextTick();

    const updatedAnchor = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-menu-anchor"]',
    );
    expect(updatedAnchor?.getAttribute('style')).toContain('left: 320px');
    expect(updatedAnchor?.getAttribute('style')).toContain('top: 210px');
    expect(updatedAnchor?.dataset.menuKey).toBe('2');

    // Re-open via right-click and verify table scroll closes the menu cleanly
    const ctxEvent2 = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 200,
      clientY: 120,
    });
    bodyCell.element.dispatchEvent(ctxEvent2);
    await flushPromises();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="vxe-context-menu-content"]'),
    ).not.toBeNull();

    const vxeGridComp = wrapper.findComponent({ name: 'VxeGrid' });
    vxeGridComp.vm.$emit('scroll', { scrollLeft: 0, scrollTop: 48 });
    await flushPromises();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="vxe-context-menu-content"]'),
    ).toBeNull();

    // Switching to empty state while open closes menu & prevents ghost reopen
    bodyCell.element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 200,
        clientY: 120,
      }),
    );
    await flushPromises();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="vxe-context-menu-content"]'),
    ).not.toBeNull();

    sourceRows.value = [];
    await tableState.loadPage();
    await flushPromises();
    await nextTick();
    expect(wrapper.find('[data-testid="vxe-grid-empty"]').exists()).toBe(true);
    expect(
      document.body.querySelector('[data-testid="vxe-context-menu-content"]'),
    ).toBeNull();

    sourceRows.value = [{ id: 'row-2', name: 'Beta' }];
    await tableState.loadPage();
    await flushPromises();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="vxe-context-menu-content"]'),
    ).toBeNull();

    setActionMenuIcons(true);
    wrapper.unmount();
    document.body.innerHTML = '';
  });

  it('toggles global action menu icons from OperonVxeToolbar columns popover', async () => {
    setActionMenuIcons(true);
    const { showMenuIcons } = useActionMenuIcons();
    const wrapper = mount(OperonVxeToolbar, {
      attachTo: document.body,
      props: {
        bulkActions: [
          {
            id: 'primary',
            items: [
              {
                icon: { template: '<svg data-testid="bulk-edit" />' },
                id: 'edit',
                label: 'Edit',
              },
            ],
          },
        ],
        columns: [{ field: 'name', fixed: null, title: 'Name', visible: true }],
        onClearSelection: vi.fn(),
        selectedCount: 2,
      },
    });

    await wrapper.find('[data-testid="vxe-bulk-trigger"]').trigger('click');
    await flushPromises();
    await nextTick();

    expect(
      document.body.querySelector('[data-testid="vxe-bulk-clear"] svg'),
    ).not.toBeNull();
    expect(
      document.body.querySelector(
        '[data-testid="vxe-bulk-edit"] [data-testid="bulk-edit"]',
      ),
    ).not.toBeNull();

    // Toggle global menu icons OFF via Columns popover
    await wrapper.find('[data-testid="vxe-toolbar-columns"]').trigger('click');
    await flushPromises();

    const toggleEl = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-menu-icons-toggle"]',
    );
    expect(toggleEl).not.toBeNull();
    toggleEl?.click();
    await nextTick();

    expect(showMenuIcons.value).toBe(false);

    // Re-open bulk menu and verify both bulk item icons and clear icon are hidden
    await wrapper.find('[data-testid="vxe-bulk-trigger"]').trigger('click');
    await flushPromises();
    await nextTick();

    expect(
      document.body.querySelector('[data-testid="vxe-bulk-clear"] svg'),
    ).toBeNull();
    expect(
      document.body.querySelector(
        '[data-testid="vxe-bulk-edit"] [data-testid="bulk-edit"]',
      ),
    ).toBeNull();

    setActionMenuIcons(true);
    wrapper.unmount();
    document.body.innerHTML = '';
  });

  it('shows bulk actions with selection header & clear action when right-clicking a selected row, and row actions on unselected rows', async () => {
    setActionMenuIcons(true);
    const onBulkRun = vi.fn();
    const onSingleEdit = vi.fn();
    const IconStub = { template: '<svg data-testid="bulk-ctx-icon" />' };
    let tableState!: ReturnType<
      typeof useOperonVxeTable<{ id: string; name: string }>
    >;

    const wrapper = mount(
      defineComponent({
        setup() {
          const gridRef = ref(null);
          tableState = useOperonVxeTable<{ id: string; name: string }>({
            autoFetch: false,
            bulkActions: ({ selectedRows }) => [
              {
                id: 'bulk-ops',
                items: [
                  {
                    icon: IconStub,
                    id: 'bulk-run',
                    label: `Run ${selectedRows.length} selected`,
                    onSelect: () => onBulkRun(selectedRows.map((r) => r.id)),
                  },
                ],
              },
            ],
            columns: [{ field: 'name', title: 'Name' }],
            createGridOptions: ({ data }) => ({
              columns: [{ field: 'name', title: 'Name' }],
              data,
              rowConfig: { keyField: 'id' },
            }),
            defaultContextMenu: true,
            fetchPage: async () => ({
              items: [
                { id: 'row-1', name: 'Alpha' },
                { id: 'row-2', name: 'Beta' },
                { id: 'row-3', name: 'Gamma' },
              ],
              total: 3,
            }),
            gridRef,
            resolveRowActions: ({ row }) => [
              {
                id: 'row-ops',
                items: [
                  {
                    icon: IconStub,
                    id: 'edit',
                    label: `Edit ${row.name}`,
                    onSelect: () => onSingleEdit(row.id),
                  },
                ],
              },
            ],
          });
          return () =>
            h(OperonVxeGrid, {
              onCheckboxChange: tableState.onCheckboxChange,
              options: tableState.gridOptions.value as never,
              ref: gridRef,
            });
        },
      }),
      {
        attachTo: document.body,
        global: {
          plugins: [{ install: (testApp) => setupOperonVxeTable(testApp) }],
        },
      },
    );

    await tableState.loadPage();
    await flushPromises();
    await nextTick();

    // Select row-1 & row-2, leave row-3 unselected
    tableState.selectedRows.value = [
      { id: 'row-1', name: 'Alpha' },
      { id: 'row-2', name: 'Beta' },
    ];
    await nextTick();

    const bodyRows = wrapper.findAll('tr.vxe-body--row');
    expect(bodyRows.length).toBeGreaterThanOrEqual(3);

    // 1. Right-click selected row-1 -> keeps row-1 single action at root and nests bulk actions under "2 selected" submenu
    const selectedCell = bodyRows[0]?.find('td');
    selectedCell?.element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 180,
        clientY: 110,
      }),
    );
    await flushPromises();
    await nextTick();

    expect(
      document.body.querySelector('[data-testid="vxe-context-menu-header"]'),
    ).toBeNull();
    expect(
      document.body.querySelector('[data-testid="vxe-context-action-edit"]')
        ?.textContent,
    ).toContain('Edit Alpha');
    expect(
      document.body.querySelector(
        '[data-testid="vxe-context-action-bulk-run"]',
      ),
    ).toBeNull();

    const bulkTrigger = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-bulk-selection"]',
    );
    expect(bulkTrigger?.textContent).toContain('2 selected');
    bulkTrigger?.click();
    await flushPromises();
    await nextTick();

    // Drill-down displays Back button with submenu title and keeps menu open
    const backBtn = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-back"]',
    );
    expect(backBtn?.textContent).toContain('2 selected');
    expect(
      document.body.querySelector('[data-testid="vxe-context-action-edit"]'),
    ).toBeNull();

    // Clicking Back returns to root menu items without closing menu
    backBtn?.click();
    await flushPromises();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="vxe-context-action-edit"]')
        ?.textContent,
    ).toContain('Edit Alpha');

    // Drill into bulk submenu again and invoke bulk action
    document.body
      .querySelector<HTMLElement>(
        '[data-testid="vxe-context-action-bulk-selection"]',
      )
      ?.click();
    await flushPromises();
    await nextTick();

    const bulkRunItem = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-bulk-run"]',
    );
    expect(bulkRunItem?.textContent).toContain('Run 2 selected');
    bulkRunItem?.click();
    await flushPromises();
    expect(onBulkRun).toHaveBeenCalledWith(['row-1', 'row-2']);

    // 2. Right-click unselected row-3 -> shows row-3 single actions at root with bulk selection submenu still isolated
    const unselectedCell = bodyRows[2]?.find('td');
    unselectedCell?.element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 220,
        clientY: 160,
      }),
    );
    await flushPromises();
    await nextTick();

    const editItem = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-edit"]',
    );
    expect(editItem?.textContent).toContain('Edit Gamma');
    editItem?.click();
    await flushPromises();
    expect(onSingleEdit).toHaveBeenCalledWith('row-3');

    // 3. Re-open on selected row-2, open bulk submenu, and click Clear selection -> clears selectedRows
    bodyRows[1]?.find('td').element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 190,
        clientY: 130,
      }),
    );
    await flushPromises();
    await nextTick();

    const bulkTriggerAgain = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-bulk-selection"]',
    );
    bulkTriggerAgain?.click();
    await flushPromises();
    await nextTick();

    const clearItem = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-clear-selection"]',
    );
    expect(clearItem).not.toBeNull();
    clearItem?.click();
    await flushPromises();
    expect(tableState.selectedRows.value).toHaveLength(0);

    // 4. Closing during the nextTick remount window must not re-open a stale context menu
    unselectedCell?.element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 200,
        clientY: 140,
      }),
    );
    const contextMenuCmp = wrapper.findComponent({
      name: 'OperonVxeContextMenu',
    });
    (contextMenuCmp.vm as { close: () => void }).close();
    await flushPromises();
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="vxe-context-menu-content"]'),
    ).toBeNull();

    setActionMenuIcons(true);
    wrapper.unmount();
    document.body.innerHTML = '';
  });

  it('keeps #footer pinned inside grid surface across infiniteScroll and empty states', async () => {
    const sourceRows = ref([{ id: 'r1', name: 'Alpha' }]);
    let tableState!: ReturnType<typeof useOperonVxeTable>;

    const Host = defineComponent({
      setup() {
        const gridRef = ref<null | OperonVxeGridExpose>(null);
        tableState = useOperonVxeTable({
          columns: [{ field: 'name', title: 'Name' }],
          createGridOptions: (ctx) => ({
            columns: [{ field: 'name', title: 'Name' }],
            data: ctx.data,
            height: '100%',
            loading: ctx.loading,
          }),
          defaultInfiniteScroll: true,
          defaultPageSize: 1,
          fetchPage: createClientVxeFetcher({
            getSource: () => sourceRows.value,
          }),
          gridRef,
          rowKey: 'id',
        });
        return { gridRef, tableState };
      },
      render() {
        return h(
          OperonVxeGrid,
          {
            options: this.tableState.gridOptions.value,
            ref: 'gridRef',
          },
          {
            empty: () => h('div', 'Empty box'),
            footer: () =>
              h(
                'div',
                { 'data-testid': 'custom-status-footer' },
                `${this.tableState.loadedCount.value}/${this.tableState.totalRows.value}|${String(this.tableState.loadingMore.value)}`,
              ),
          },
        );
      },
    });

    const wrapper = mount(Host);
    await flushPromises();
    await nextTick();

    const surface = wrapper.find('.operon-vxe-grid--surface');
    expect(surface.exists()).toBe(true);
    expect(surface.classes()).toContain('flex-initial');
    expect(surface.find('[data-testid="vxe-grid-footer"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="custom-status-footer"]').text()).toBe(
      '1/1|false',
    );

    sourceRows.value = [];
    await tableState.loadPage();
    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="vxe-grid-empty"]').exists()).toBe(true);
    expect(wrapper.find('thead').exists()).toBe(true);
    expect(wrapper.find('.operon-vxe-grid--surface').classes()).toContain(
      'flex-initial',
    );
    expect(wrapper.find('.operon-vxe-grid--auto-height').exists()).toBe(true);
    expect(
      wrapper
        .find('.operon-vxe-grid--surface [data-testid="vxe-grid-footer"]')
        .exists(),
    ).toBe(true);
    expect(wrapper.find('[data-testid="custom-status-footer"]').text()).toBe(
      '0/0|false',
    );

    wrapper.unmount();
  });

  it('uses compact min-height when empty and reverts to flex-1 when maximized', async () => {
    const maximized = ref(false);
    const rows = ref<Array<{ id: string; name: string }>>([]);

    const wrapper = mount(
      defineComponent({
        setup() {
          return { maximized, rows };
        },
        render() {
          return h(
            OperonVxeGrid,
            {
              maximized: this.maximized,
              options: {
                columns: [{ field: 'name', title: 'Name' }],
                data: this.rows,
                height: '100%',
              },
            },
            {
              empty: () => h('div', 'Empty box'),
            },
          );
        },
      }),
    );

    await flushPromises();
    await nextTick();

    const gridWrapper = wrapper.find('[tabindex="0"]');
    expect(wrapper.find('.operon-vxe-grid--auto-height').exists()).toBe(true);
    expect(gridWrapper.classes()).toContain('min-h-[260px]');

    rows.value = [{ id: '1', name: 'Row 1' }];
    await nextTick();
    expect(gridWrapper.classes()).not.toContain('min-h-[260px]');

    maximized.value = true;
    await nextTick();
    expect(wrapper.find('.operon-vxe-grid--maximized').exists()).toBe(true);
    expect(wrapper.find('.operon-vxe-grid--auto-height').exists()).toBe(false);
    expect(wrapper.find('.operon-vxe-grid--surface').classes()).toContain(
      'flex-1',
    );

    wrapper.unmount();
  });

  it('renders OperonVxeFooterMetrics cleanly and emits preset filter clicks', async () => {
    const selectedFilters = ref<Record<string, string[]>>({});
    const wrapper = mount(OperonVxeFooterMetrics, {
      props: {
        items: [
          { key: 'all', label: 'All', value: 25 },
          {
            columnId: 'status',
            filterValue: 'running',
            key: 'running',
            label: 'Running',
            value: 3,
          },
        ],
        loaded: 10,
        selectedFilters: selectedFilters.value,
        total: 25,
      },
    });

    expect(wrapper.find('[data-testid="footer-rows-ratio"]').text()).toBe(
      '10 / 25',
    );
    expect(
      wrapper.find('[data-testid="metric-footer-all"]').classes(),
    ).not.toContain('bg-primary/15');

    await wrapper
      .find('[data-testid="metric-footer-running"]')
      .trigger('click');
    expect(wrapper.emitted('applyPreset')).toEqual([['status', 'running']]);

    await wrapper.setProps({
      loaded: 25,
      selectedFilters: { status: ['running'] },
      total: 3,
    });
    expect(wrapper.find('[data-testid="footer-rows-ratio"]').text()).toBe(
      '3 / 25',
    );
    expect(
      wrapper.find('[data-testid="metric-footer-running"]').classes(),
    ).toContain('bg-primary/15');

    await wrapper.setProps({
      loaded: 25,
      selectedFilters: {},
      total: 25,
    });
    expect(wrapper.find('[data-testid="footer-rows-ratio"]').text()).toContain(
      '25',
    );

    wrapper.unmount();
  });

  it('keeps gridOptions.columns referentially identical across data updates and silent refreshes', async () => {
    const sourceRows = ref([
      { id: '1', name: 'Node 1' },
      { id: '2', name: 'Node 2' },
    ]);
    let tableState!: ReturnType<
      typeof useOperonVxeTable<{ id: string; name: string }>
    >;

    const Host = defineComponent({
      setup() {
        const gridRef = ref<null | OperonVxeGridExpose<{
          id: string;
          name: string;
        }>>(null);
        tableState = useOperonVxeTable({
          columns: [
            { field: 'name', title: 'Name' },
            { field: 'id', title: 'ID' },
          ],
          createGridOptions: (ctx) => ({
            columns: [{ field: 'name', title: 'Name' }],
            data: ctx.data,
          }),
          fetchPage: createClientVxeFetcher({
            getSource: () => sourceRows.value,
          }),
          gridRef,
          storageKey: 'test-stable-columns',
        });
        return () => h('div', String(tableState.loadedCount.value));
      },
    });

    const wrapper = mount(Host);
    await flushPromises();
    await nextTick();

    const initialColumnsRef = tableState.gridOptions.value.columns;
    sourceRows.value = [...sourceRows.value, { id: '3', name: 'Node 3' }];
    await tableState.silentRefresh();
    await flushPromises();
    await nextTick();

    expect(tableState.gridOptions.value.columns).toBe(initialColumnsRef);
    expect(tableState.loadedCount.value).toBe(3);

    wrapper.unmount();
  });

  it('defers resolveGroups execution in TableRowActions until menu trigger opens', async () => {
    const onSelect = vi.fn();
    const resolveGroups = vi.fn(() => [
      {
        id: 'primary',
        items: [{ id: 'edit', label: 'Edit Profile', onSelect }],
      },
    ]);

    const wrapper = mount(TableRowActions, {
      props: {
        resolveGroups,
      },
    });
    await nextTick();

    expect(resolveGroups).not.toHaveBeenCalled();

    const trigger = wrapper.find('button[aria-haspopup="menu"]');
    expect(trigger.exists()).toBe(true);
    await trigger.trigger('click');
    await nextTick();
    await flushPromises();

    expect(resolveGroups).toHaveBeenCalledTimes(1);

    wrapper.unmount();
  });

  it('renders ☑ ▾ header checkbox dropdown, selects all 1050 matching store rows beyond loaded page slice, and enables virtualYConfig', async () => {
    const allRows = Array.from({ length: 1050 }, (_, idx) => ({
      id: `id-${idx + 1}`,
      name: `Profile ${idx + 1}`,
    }));
    const sourceRows = ref(allRows);
    let tableState!: ReturnType<
      typeof useOperonVxeTable<{ id: string; name: string }>
    >;

    const Host = defineComponent({
      setup() {
        const gridRef = ref<null | OperonVxeGridExpose<{
          id: string;
          name: string;
        }>>(null);
        tableState = useOperonVxeTable({
          columns: [{ field: 'name', title: 'Name' }],
          createGridOptions: (ctx) => ({
            columns: [{ field: 'name', title: 'Name' }],
            data: ctx.data,
            height: 360,
            rowConfig: { isHover: true, keyField: 'id' },
          }),
          defaultInfiniteScroll: false,
          defaultPageSize: 20,
          fetchPage: createClientVxeFetcher({
            getSource: () => sourceRows.value,
            matchesKeyword: (row, kw) => row.name.toLowerCase().includes(kw),
          }),
          gridRef,
          rowKey: 'id',
        });

        return () =>
          h(OperonVxeGrid, {
            onCheckboxChange: tableState.onCheckboxChange,
            options: tableState.gridOptions.value as never,
            ref: gridRef,
          });
      },
    });

    const wrapper = mount(Host, {
      attachTo: document.body,
      global: {
        plugins: [{ install: (testApp) => setupOperonVxeTable(testApp) }],
      },
    });
    await flushPromises();
    await nextTick();

    expect(tableState.loadedCount.value).toBe(20);
    expect(tableState.totalRows.value).toBe(1050);
    expect(tableState.gridOptions.value.virtualYConfig).toMatchObject({
      enabled: true,
      gt: 50,
    });
    expect(tableState.gridOptions.value.columns?.[0]).toMatchObject({
      type: 'checkbox',
      width: 62,
    });

    const headerSelectAll = wrapper.find(
      '[data-testid="vxe-header-select-all"]',
    );
    expect(headerSelectAll.exists()).toBe(true);
    await headerSelectAll.trigger('click');
    await flushPromises();
    await nextTick();

    expect(tableState.selectedRows.value).toHaveLength(1050);
    expect(tableState.headerCheckboxState.value).toBe(true);

    // Narrow to loaded 20 rows via dropdown
    const menuTrigger = wrapper.find(
      '[data-testid="vxe-header-select-menu-trigger"]',
    );
    await menuTrigger.trigger('click');
    await flushPromises();
    await nextTick();

    const selectLoadedItem = document.body.querySelector(
      '[data-testid="vxe-header-action-select-loaded"]',
    ) as HTMLElement | null;
    expect(selectLoadedItem).not.toBeNull();
    selectLoadedItem?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    await nextTick();

    expect(tableState.selectedRows.value).toHaveLength(20);
    expect(tableState.headerCheckboxState.value).toBe('indeterminate');

    // Cross-page navigation retains selection across pages
    tableState.setCurrentPage(2);
    await flushPromises();
    await nextTick();
    expect(tableState.selectedRows.value).toHaveLength(20);

    // Filter keyword and select all matching subset
    tableState.setSearchQuery('Profile 100');
    await flushPromises();
    await nextTick();
    await tableState.selectAllMatching();
    await flushPromises();
    expect(tableState.selectedRows.value.length).toBe(
      allRows.filter((r) => r.name.includes('Profile 100')).length,
    );
    expect(tableState.headerCheckboxState.value).toBe(true);

    // Header clear action clears all selections
    await tableState.clearSelection();
    await flushPromises();
    expect(tableState.selectedRows.value).toHaveLength(0);
    expect(tableState.headerCheckboxState.value).toBe(false);

    wrapper.unmount();
  });

  it('opens dedicated header context menu on right-click to sort, pin, and hide columns', async () => {
    interface TestHeaderRow {
      id: string;
      name: string;
      status: string;
    }
    const sourceRows = ref<TestHeaderRow[]>([
      { id: '1', name: 'Alpha', status: 'active' },
      { id: '2', name: 'Zulu', status: 'idle' },
    ]);
    let tableState!: ReturnType<typeof useOperonVxeTable<TestHeaderRow>>;

    const Host = defineComponent({
      setup() {
        const gridRef = ref<null | OperonVxeGridExpose<TestHeaderRow>>(null);
        tableState = useOperonVxeTable<TestHeaderRow>({
          columns: [
            { field: 'name', title: 'Name' },
            { field: 'status', title: 'Status' },
          ],
          createGridOptions: (ctx) => ({
            columns: [
              { field: 'name', sortable: true, title: 'Name' },
              { field: 'status', title: 'Status' },
            ],
            data: ctx.data,
            sortConfig: { remote: true },
          }),
          defaultContextMenu: false,
          fetchPage: createClientVxeFetcher({
            getSource: () => sourceRows.value,
            sortExtractors: {
              name: (row) => row.name,
            },
          }),
          gridRef,
          storageKey: 'test-header-context-menu',
        });
        return () =>
          h(OperonVxeGrid<TestHeaderRow>, {
            options: tableState.gridOptions.value,
            ref: gridRef,
            onSortChange: tableState.onSortChange,
          });
      },
    });

    const host = document.createElement('div');
    document.body.append(host);
    const wrapper = mount(Host, {
      attachTo: host,
      global: {
        plugins: [
          {
            install(testApp) {
              setupOperonVxeTable(testApp);
            },
          },
        ],
      },
    });
    await flushPromises();
    await nextTick();

    const headers = wrapper.findAll('th.vxe-header--column[colid]');
    const statusHeader = headers.find((el) => el.text().includes('Status'));
    expect(statusHeader?.exists()).toBe(true);
    expect(statusHeader?.find('.vxe-cell--col-resizable').exists()).toBe(true);

    statusHeader?.element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 20,
      }),
    );
    await flushPromises();
    await nextTick();

    expect(
      document.body.querySelector('[data-testid="vxe-context-menu-header"]')
        ?.textContent,
    ).toContain('Status');
    const hideItem = document.body.querySelector(
      '[data-testid="vxe-context-action-hide-column"]',
    ) as HTMLElement | null;
    expect(hideItem).not.toBeNull();
    hideItem?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    await nextTick();

    expect(tableState.columnVisibility.status).toBe(false);

    const nameHeader = wrapper
      .findAll('th.vxe-header--column[colid]')
      .find((el) => el.text().includes('Name'));
    nameHeader?.element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 80,
        clientY: 20,
      }),
    );
    await flushPromises();
    await nextTick();

    const hideLastItem = document.body.querySelector(
      '[data-testid="vxe-context-action-hide-column"]',
    ) as HTMLElement | null;
    expect(hideLastItem?.getAttribute('aria-disabled')).toBe('true');

    const sortDescItem = document.body.querySelector(
      '[data-testid="vxe-context-action-sort-desc"]',
    ) as HTMLElement | null;
    expect(sortDescItem).not.toBeNull();
    sortDescItem?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    await nextTick();

    expect(tableState.gridOptions.value.data?.[0]?.name).toBe('Zulu');

    nameHeader?.element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 80,
        clientY: 20,
      }),
    );
    await flushPromises();
    await nextTick();

    const resetItem = document.body.querySelector(
      '[data-testid="vxe-context-action-reset-columns"]',
    ) as HTMLElement | null;
    expect(resetItem).not.toBeNull();
    resetItem?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    await nextTick();

    expect(tableState.columnVisibility.status).toBe(true);

    wrapper.unmount();
    host.remove();
  });

  it('supports Move left, Move right, Move to start, and Move to end in header context menu', async () => {
    let tableState!: ReturnType<typeof useOperonVxeTable>;

    const Host = defineComponent({
      setup() {
        const gridRef = ref<null | OperonVxeGridExpose>(null);
        tableState = useOperonVxeTable({
          columns: [
            { field: 'name', title: 'Name' },
            { field: 'secret', title: 'Secret' },
            { field: 'status', title: 'Status' },
            { field: 'owner', title: 'Owner' },
          ],
          createGridOptions: (ctx) => ({
            columns: [
              { field: 'name', title: 'Name' },
              { field: 'secret', title: 'Secret' },
              { field: 'status', title: 'Status' },
              { field: 'owner', title: 'Owner' },
            ],
            data: ctx.data,
          }),
          defaultColumnVisibility: { secret: false },
          fetchPage: createClientVxeFetcher({
            getSource: () => [{ id: '1', name: 'Alpha', status: 'ok' }],
          }),
          gridRef,
        });
        return { gridRef, tableState };
      },
      render() {
        return h(OperonVxeGrid, {
          options: this.tableState.gridOptions.value,
          ref: 'gridRef',
        });
      },
    });

    const host = document.createElement('div');
    document.body.append(host);
    const wrapper = mount(Host, {
      attachTo: host,
      global: {
        plugins: [
          {
            install(testApp) {
              setupOperonVxeTable(testApp);
            },
          },
        ],
      },
    });
    await flushPromises();
    await nextTick();

    const openHeaderMenu = async (title: string) => {
      const targetHeader = wrapper
        .findAll('th.vxe-header--column[colid]')
        .find((el) => el.text().includes(title));
      expect(targetHeader?.exists()).toBe(true);
      targetHeader?.element.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: 80,
          clientY: 20,
        }),
      );
      await flushPromises();
      await nextTick();
    };

    await openHeaderMenu('Name');
    const moveLeftDisabled = document.body.querySelector(
      '[data-testid="vxe-context-action-move-left"]',
    ) as HTMLElement | null;
    const moveStartDisabled = document.body.querySelector(
      '[data-testid="vxe-context-action-move-start"]',
    ) as HTMLElement | null;
    const moveRight = document.body.querySelector(
      '[data-testid="vxe-context-action-move-right"]',
    ) as HTMLElement | null;

    expect(moveLeftDisabled?.dataset.disabled).toBeDefined();
    expect(moveStartDisabled?.dataset.disabled).toBeDefined();
    expect(moveRight?.dataset.disabled).toBeUndefined();

    // Moving Name right skips hidden Secret and puts Name after Status.
    moveRight?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    await nextTick();

    const visibleAfterRight = tableState.toolbarColumns.value
      .filter((col) => col.visible)
      .map((col) => col.field);
    expect(visibleAfterRight).toEqual(['status', 'name', 'owner']);

    await openHeaderMenu('Status');
    const moveEnd = document.body.querySelector(
      '[data-testid="vxe-context-action-move-end"]',
    ) as HTMLElement | null;
    moveEnd?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    await nextTick();

    const visibleAfterEnd = tableState.toolbarColumns.value
      .filter((col) => col.visible)
      .map((col) => col.field);
    expect(visibleAfterEnd).toEqual(['name', 'owner', 'status']);

    wrapper.unmount();
    host.remove();
  });

  it('selects cells on click without triggering dblclick, supports arrow navigation, copy, Enter activation, and Escape clear', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      'clipboard',
    );
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const onCellDblclick = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);

    const wrapper = mount(
      defineComponent({
        setup() {
          const gridRef = ref<null | OperonVxeGridExpose>(null);
          const options = ref({
            columns: [
              { type: 'checkbox' as const, width: 48 },
              { field: 'name', title: 'Name' },
              { field: 'seed', title: 'Seed' },
            ],
            data: [
              { id: 'r1', name: 'Alpha', seed: '101' },
              { id: 'r2', name: 'Beta', seed: '202' },
            ],
            rowConfig: { keyField: 'id' },
          });
          return { gridRef, onCellDblclick, options };
        },
        template: `
          <OperonVxeGrid
            ref="gridRef"
            :options="options"
            @cell-dblclick="onCellDblclick"
          />
        `,
      }),
      {
        attachTo: host,
        global: {
          components: { OperonVxeGrid },
          plugins: [
            {
              install(testApp) {
                setupOperonVxeTable(testApp);
              },
            },
          ],
        },
      },
    );

    await flushPromises();
    await nextTick();

    const firstRowCells = host.querySelectorAll<HTMLElement>(
      'tbody tr:first-child td.vxe-body--column',
    );
    const checkboxHeader = host.querySelector<HTMLElement>(
      'thead th.vxe-header--column.col--checkbox',
    );
    expect(checkboxHeader?.classList.contains('col--center')).toBe(true);
    const checkboxCell = firstRowCells[0];
    expect(checkboxCell?.classList.contains('col--center')).toBe(true);
    const nameCell = firstRowCells[1];
    checkboxCell?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await nextTick();
    expect(wrapper.vm.gridRef?.getSelectedCell()).toBeNull();

    nameCell?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    await nextTick();

    expect(wrapper.vm.gridRef?.getSelectedCell()?.field).toBe('name');
    expect(nameCell?.classList.contains('operon-cell--selected')).toBe(true);
    expect(onCellDblclick).not.toHaveBeenCalled();

    const focusRoot = host.querySelector<HTMLElement>('[tabindex="0"]');
    focusRoot?.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }),
    );
    await flushPromises();
    await nextTick();
    expect(wrapper.vm.gridRef?.getSelectedCell()?.field).toBe('seed');

    focusRoot?.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }),
    );
    await flushPromises();
    await nextTick();
    expect(wrapper.vm.gridRef?.getSelectedCell()).toMatchObject({
      field: 'seed',
      rowKey: 'r2',
    });

    focusRoot?.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        ctrlKey: true,
        key: 'c',
      }),
    );
    expect(writeText).toHaveBeenCalledWith('202');

    focusRoot?.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }),
    );
    expect(onCellDblclick).toHaveBeenCalledTimes(1);

    focusRoot?.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }),
    );
    await nextTick();
    expect(wrapper.vm.gridRef?.getSelectedCell()).toBeNull();

    expect(isInteractiveVxeCellTarget({ column: { field: 'actions' } })).toBe(
      true,
    );
    expect(
      isInteractiveVxeCellTarget({
        column: { editRender: { name: 'ShadcnInput' }, field: 'seed' },
      }),
    ).toBe(true);
    expect(isInteractiveVxeCellTarget({ column: { field: 'seed' } })).toBe(
      false,
    );

    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', originalClipboard);
    }
    wrapper.unmount();
    host.remove();
  });

  it('adds Copy cell action to right-click context menu and ignores empty placeholder dashes', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      'clipboard',
    );
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const host = document.createElement('div');
    document.body.append(host);

    const wrapper = mount(
      defineComponent({
        setup() {
          const gridRef = ref<null | OperonVxeGridExpose>(null);
          const options = ref({
            columns: [
              { field: 'domain', title: 'Domain' },
              { field: 'proxy', title: 'Proxy' },
            ],
            data: [
              { id: 'r1', domain: 'google.com', proxy: null },
              {
                id: 'r2',
                domain: 'facebook.com',
                proxy: 'socks5://127.0.0.1:1080',
              },
            ],
            rowConfig: { keyField: 'id' },
          });
          return { gridRef, options };
        },
        template: '<OperonVxeGrid ref="gridRef" :options="options" />',
      }),
      {
        attachTo: host,
        global: {
          components: { OperonVxeGrid },
          plugins: [
            {
              install(testApp) {
                setupOperonVxeTable(testApp);
              },
            },
          ],
        },
      },
    );

    await flushPromises();
    await nextTick();

    const firstRowCells = host.querySelectorAll<HTMLElement>(
      'tbody tr:first-child td.vxe-body--column',
    );
    const domainCell = firstRowCells[0];
    domainCell?.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 180,
        clientY: 100,
      }),
    );
    await flushPromises();
    await nextTick();

    expect(wrapper.vm.gridRef?.getSelectedCell()?.field).toBe('domain');
    const copyCellItem = document.body.querySelector<HTMLElement>(
      '[data-testid="vxe-context-action-copy-cell"]',
    );
    expect(copyCellItem).not.toBeNull();
    copyCellItem?.click();
    await flushPromises();
    await nextTick();
    expect(writeText).toHaveBeenCalledWith('google.com');

    const emptyCellEl = document.createElement('td');
    emptyCellEl.textContent = '—';
    expect(
      readVxeCellText({
        cellEl: emptyCellEl,
        column: { field: 'proxy', id: 'proxy', visible: true } as any,
        row: { id: 'r1', proxy: null },
      }),
    ).toBe('');
    expect(
      readVxeCellText({
        column: { field: 'tags', id: 'tags', visible: true } as any,
        row: { id: 'r1', tags: ['fb', 'warm'] },
      }),
    ).toBe('fb, warm');

    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', originalClipboard);
    }
    wrapper.unmount();
    host.remove();
  });

  it('hides view mode ToggleGroup in OperonVxeToolbar when onUpdateViewMode is omitted', () => {
    const wrapper = mount(OperonVxeToolbar, {
      props: {
        columns: [{ field: 'name', title: 'Name', visible: true }],
        onExportCsv: vi.fn(),
        onToggleContextMenu: vi.fn(),
      },
    });

    expect(wrapper.find('[data-testid="vxe-toolbar-view-mode"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-testid="vxe-toolbar-density"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.find('[data-testid="vxe-toolbar-context-menu"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="vxe-toolbar-export"]').attributes('disabled'),
    ).toBeUndefined();
    wrapper.unmount();
  });

  it('hides table-only controls and disables CSV export in card mode while switching cleanly', async () => {
    const onUpdateViewMode = vi.fn();
    const wrapper = mount(OperonVxeToolbar, {
      props: {
        columns: [{ field: 'name', title: 'Name', visible: true }],
        onExportCsv: vi.fn(),
        onToggleContextMenu: vi.fn(),
        onUpdateViewMode,
        viewMode: 'card',
      },
    });

    expect(wrapper.find('[data-testid="vxe-toolbar-view-mode"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-testid="vxe-toolbar-density"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-testid="vxe-toolbar-context-menu"]').exists(),
    ).toBe(false);
    expect(wrapper.find('[data-testid="vxe-columns-trigger"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-testid="vxe-toolbar-export"]').attributes('disabled'),
    ).toBeDefined();

    await wrapper.find('[data-testid="vxe-view-table"]').trigger('click');
    expect(onUpdateViewMode).toHaveBeenCalledWith('table');
    wrapper.unmount();
  });

  it('renders #card-item grid, unboxed surface, empty state, and scrollBoundary in OperonVxeGrid card mode', async () => {
    const items = [
      { id: '1', name: 'Alpha' },
      { id: '2', name: 'Beta' },
    ];
    const wrapper = mount(OperonVxeGrid, {
      props: {
        options: {
          columns: [{ field: 'name', title: 'Name' }],
          data: items,
        },
        viewMode: 'card',
      },
      slots: {
        'card-item': ({ row }: any) =>
          h('div', { class: 'test-card-row' }, row.name),
        empty: () => h('div', { class: 'test-empty' }, 'Empty!'),
      },
    });

    expect(wrapper.find('.operon-vxe-grid--surface-cards').exists()).toBe(true);
    const cards = wrapper.findAll('.test-card-row');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.text()).toBe('Alpha');
    expect(cards[1]?.text()).toBe('Beta');

    const scrollEl = wrapper.find('[data-testid="vxe-grid-card-scroll"]')
      .element as HTMLElement;
    Object.defineProperty(scrollEl, 'scrollHeight', { value: 500 });
    Object.defineProperty(scrollEl, 'clientHeight', { value: 400 });
    Object.defineProperty(scrollEl, 'scrollTop', { value: 90 });
    scrollEl.dispatchEvent(new Event('scroll'));
    expect(wrapper.emitted('scrollBoundary')?.[0]).toEqual([
      { isBottom: true, isLeft: false, isRight: false, isTop: false },
    ]);

    await wrapper.setProps({
      options: {
        columns: [{ field: 'name', title: 'Name' }],
        data: [],
      },
    });
    expect(wrapper.find('[data-testid="vxe-grid-empty"]').exists()).toBe(true);
    expect(
      wrapper.find('[data-testid="vxe-grid-empty"]').attributes('style'),
    ).toBeUndefined();
    wrapper.unmount();
  });

  it('persists explicit viewMode only and keeps row selection helper synced in useOperonVxeTable', async () => {
    const storageKey = 'operon:test:vxe-card-view-mode';
    window.localStorage.removeItem(storageKey);

    const gridRef = ref<null | OperonVxeGridExpose<{
      id: string;
      name: string;
    }>>(null);
    let api!: ReturnType<
      typeof useOperonVxeTable<{ id: string; name: string }>
    >;

    const TestHost = defineComponent({
      setup() {
        api = useOperonVxeTable({
          autoFetch: false,
          columns: [{ field: 'name', title: 'Name' }],
          createGridOptions: (ctx) => ({
            columns: [{ field: 'name', title: 'Name' }],
            data: ctx.data,
          }),
          fetchPage: createClientVxeFetcher({
            getSource: () => [
              { id: 'r1', name: 'Row 1' },
              { id: 'r2', name: 'Row 2' },
            ],
          }),
          gridRef,
          storageKey,
        });
        return () => h('div');
      },
    });

    const wrapper = mount(TestHost);
    await api.loadPage();
    expect(api.explicitViewMode.value).toBeNull();
    expect(api.viewMode.value).toBe('table');
    expect(window.localStorage.getItem(storageKey)).toBeNull();

    await api.toggleRowSelection({ id: 'r1', name: 'Row 1' });
    expect(api.isRowSelected({ id: 'r1', name: 'Row 1' })).toBe(true);
    expect(api.selectedRows.value).toHaveLength(1);

    api.setViewMode('card');
    await nextTick();
    expect(api.viewMode.value).toBe('card');
    const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? '{}');
    expect(stored.viewMode).toBe('card');

    wrapper.unmount();

    const wrapper2 = mount(TestHost);
    expect(api.explicitViewMode.value).toBe('card');
    expect(api.viewMode.value).toBe('card');
    wrapper2.unmount();
    window.localStorage.removeItem(storageKey);
  });

  it('renders OperonVxeCard with equal-height footer, selected state, and checkbox toggle', async () => {
    const onToggleSelect = vi.fn();
    const wrapper = mount(OperonVxeCard, {
      props: {
        onToggleSelect,
        selected: true,
        selectLabel: 'Alpha',
      },
      slots: {
        content: () => h('p', 'Body'),
        footer: () => h('button', 'Action'),
        header: () => h('h3', 'Alpha'),
      },
    });

    const card = wrapper.find('[data-testid="vxe-card-item"]');
    expect(card.attributes('data-slot')).toBe('card');
    expect(card.attributes('data-selected')).toBe('true');
    expect(card.classes()).toContain('h-full');
    expect(wrapper.find('[data-slot="card-header"]').exists()).toBe(true);
    expect(
      wrapper
        .find(
          '[data-slot="card-header"] [data-slot="card-action"] [data-testid="vxe-card-checkbox"]',
        )
        .exists(),
    ).toBe(true);
    expect(wrapper.find('[data-slot="card-content"]').exists()).toBe(true);
    expect(wrapper.find('[data-slot="card-footer"]').exists()).toBe(true);
    expect(wrapper.html()).toContain('mt-auto');

    await wrapper.find('[data-testid="vxe-card-checkbox"]').trigger('click');
    expect(onToggleSelect).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('shows card-mode sort dropdown only in card mode when sortable options exist', () => {
    const cardWrapper = mount(OperonVxeToolbar, {
      props: {
        onSortChange: vi.fn(),
        onUpdateViewMode: vi.fn(),
        sortOptions: [{ field: 'title', title: 'Title' }],
        viewMode: 'card',
      },
    });
    expect(cardWrapper.find('[data-testid="vxe-toolbar-sort"]').exists()).toBe(
      true,
    );
    cardWrapper.unmount();

    const tableWrapper = mount(OperonVxeToolbar, {
      props: {
        onSortChange: vi.fn(),
        onUpdateViewMode: vi.fn(),
        sortOptions: [{ field: 'title', title: 'Title' }],
        viewMode: 'table',
      },
    });
    expect(tableWrapper.find('[data-testid="vxe-toolbar-sort"]').exists()).toBe(
      false,
    );
    tableWrapper.unmount();
  });

  it('reuses OperonVxeCheckboxHeader and renders load-more fallback in card mode', async () => {
    const binding = {
      clearSelection: vi.fn(async () => {}),
      headerCheckboxState: ref<'indeterminate' | boolean>(false),
      invertLoadedSelection: vi.fn(async () => {}),
      loadedCount: ref(2),
      selectAllMatching: vi.fn(async () => {}),
      selectedCount: ref(1),
      selectingAll: ref(false),
      selectLoadedRows: vi.fn(async () => {}),
      toggleHeaderCheckbox: vi.fn(async () => {}),
      totalRows: ref(4),
    };
    const wrapper = mount(OperonVxeGrid, {
      props: {
        hasMore: true,
        onToggleRowSelection: vi.fn(),
        options: {
          checkboxConfig: attachVxeCheckboxHeaderBinding({}, binding),
          columns: [{ field: 'name', title: 'Name' }],
          data: [
            { id: '1', name: 'One' },
            { id: '2', name: 'Two' },
          ],
        },
        viewMode: 'card',
      },
      slots: {
        'card-item': ({ row }: any) => h('div', row.name),
      },
    });

    expect(
      wrapper.find('[data-testid="vxe-grid-card-selection-bar"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="vxe-header-checkbox-group"]').exists(),
    ).toBe(true);

    const loadMoreBtn = wrapper.find(
      '[data-testid="vxe-grid-card-load-more"] button',
    );
    expect(loadMoreBtn.exists()).toBe(true);
    await loadMoreBtn.trigger('click');
    expect(wrapper.emitted('loadMore')).toHaveLength(1);
    wrapper.unmount();
  });

  it('auto-derives sortOptions, exposes hasMore, and never persists mobile responsive default', async () => {
    const storageKey = 'operon:test:vxe-mobile-no-persist';
    window.localStorage.removeItem(storageKey);
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => ({
        addEventListener: vi.fn(),
        matches: true,
        removeEventListener: vi.fn(),
      })),
    });

    try {
      const gridRef = ref<null | OperonVxeGridExpose<{
        id: string;
        title: string;
      }>>(null);
      let api!: ReturnType<
        typeof useOperonVxeTable<{ id: string; title: string }>
      >;

      const TestHost = defineComponent({
        setup() {
          api = useOperonVxeTable({
            autoFetch: false,
            columns: [{ field: 'title', title: 'Quiz Title' }],
            createGridOptions: (ctx) => ({
              columns: [
                { field: 'title', sortable: true, title: 'Quiz Title' },
                { field: 'actions', title: 'Actions' },
              ],
              data: ctx.data,
            }),
            defaultPageSize: 1,
            fetchPage: createClientVxeFetcher({
              getSource: () => [
                { id: '1', title: 'Alpha' },
                { id: '2', title: 'Beta' },
              ],
            }),
            gridRef,
            storageKey,
          });
          return () =>
            h(
              OperonVxeGrid,
              {
                options: api.gridOptions.value as any,
                viewMode: api.explicitViewMode.value ?? undefined,
              },
              {
                'card-item': ({ row }: any) => h('div', row.title),
              },
            );
        },
      });

      const wrapper = mount(TestHost);
      await api.loadPage();
      await flushPromises();

      expect(api.sortOptions.value).toEqual([
        { field: 'title', title: 'Quiz Title' },
      ]);
      expect(api.hasMore.value).toBe(true);
      expect(wrapper.find('[data-testid="vxe-grid-cards"]').exists()).toBe(
        true,
      );
      expect(api.explicitViewMode.value).toBeNull();
      expect(window.localStorage.getItem(storageKey)).toBeNull();
      wrapper.unmount();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: originalMatchMedia,
      });
      window.localStorage.removeItem(storageKey);
    }
  });
});

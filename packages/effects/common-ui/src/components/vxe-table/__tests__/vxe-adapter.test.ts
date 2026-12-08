import type { VNode } from 'vue';

import { flushPromises, mount } from '@vue/test-utils';
import { createApp, defineComponent, h, isVNode, nextTick, ref } from 'vue';

import { describe, expect, it, vi } from 'vitest';
import { VxeUI } from 'vxe-pc-ui';

import {
  createClientVxeFetcher,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  setupOperonVxeTable,
  syncOperonVxeLocale,
  syncOperonVxeTheme,
  useOperonVxeTable,
  useVxeContextMenu,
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

  it('injects row actions into context menu via useVxeContextMenu when enabled', () => {
    const onSave = vi.fn();
    const onDisabled = vi.fn();
    const onHidden = vi.fn();

    const ctx = useVxeContextMenu<{ id: string }>({
      resolveActions: () => [
        {
          id: 'ops',
          items: [
            { id: 'save', label: 'Save row', onSelect: onSave },
            {
              disabled: true,
              id: 'revert',
              label: 'Revert row',
              onSelect: onDisabled,
            },
            { hidden: true, id: 'secret', label: 'Hidden', onSelect: onHidden },
          ],
        },
        {
          id: 'empty-group',
          items: [
            { hidden: true, id: 'skip', label: 'Skip', onSelect: onHidden },
          ],
        },
      ],
    });

    expect(ctx.enabled.value).toBe(false);
    expect(ctx.menuConfig.value.enabled).toBe(false);

    ctx.toggle();
    expect(ctx.enabled.value).toBe(true);
    expect(ctx.menuConfig.value).toMatchObject({
      className: 'operon-vxe-context-menu',
      enabled: true,
      transfer: true,
    });

    const menuOptions = ctx.menuConfig.value.body?.options ?? [];
    expect(
      ctx.menuConfig.value.visibleMethod?.({
        $table: {} as never,
        columns: [],
        options: menuOptions,
        row: { id: '1' },
        type: 'header',
      }),
    ).toBe(false);

    const visible = ctx.menuConfig.value.visibleMethod?.({
      $table: {} as never,
      columns: [],
      options: menuOptions,
      row: { id: '1' },
      type: 'body',
    });
    expect(visible).toBe(true);
    expect(menuOptions).toEqual([
      [
        { code: 'save', disabled: false, name: 'Save row', visible: true },
        { code: 'revert', disabled: true, name: 'Revert row', visible: true },
      ],
    ]);

    ctx.onMenuClick({ menu: { code: 'revert' } } as never);
    expect(onDisabled).not.toHaveBeenCalled();

    ctx.onMenuClick({ menu: { code: 'save' } } as never);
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
    mount(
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
        table.gridOptions.value.columns?.map((col) => [
          col.field,
          col.visible,
          col.fixed,
        ]),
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
});

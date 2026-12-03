import type { DataTableFeatures } from '../features';

import { createApp, h, nextTick, ref } from 'vue';

import { createColumnHelper } from '@tanstack/vue-table';
import { describe, expect, it, vi } from 'vitest';

import { includesFilterFn } from '../columns-helpers';
import DataTableActiveFilters from '../data-table-active-filters.vue';
import DataTableBulkBar from '../data-table-bulk-bar.vue';
import DataTableColumnHeader from '../data-table-column-header.vue';
import DataTableFilterMenu from '../data-table-filter-menu.vue';
import DataTableToolbar from '../data-table-toolbar.vue';
import DataTableViewOptions from '../data-table-view-options.vue';
import DataTable from '../data-table.vue';

interface ServiceNode {
  latencyMs: number;
  nodeId: string;
  region: string;
  status: 'degraded' | 'healthy';
}

const helper = createColumnHelper<DataTableFeatures, ServiceNode>();

const serviceColumns = helper.columns([
  helper.accessor('nodeId', {
    header: ({ column }) =>
      h(DataTableColumnHeader, { column, title: 'Node ID' }),
    cell: ({ row }) => h('span', row.original.nodeId),
  }),
  helper.accessor('region', {
    meta: { label: 'Cluster Region' },
    header: 'Region',
    cell: ({ row }) => h('span', row.original.region),
  }),
  helper.accessor('status', {
    header: 'Status',
    cell: ({ row }) =>
      h(
        'span',
        { 'data-testid': `status-${row.original.nodeId}` },
        row.original.status,
      ),
  }),
]);

function makeSeedNodes(count: number): ServiceNode[] {
  return Array.from({ length: count }, (_, idx) => ({
    nodeId: `NODE-${idx + 1}`,
    region: idx % 2 === 0 ? 'ap-southeast-1' : 'eu-central-1',
    status: 'healthy',
    latencyMs: 12 + idx,
  }));
}

describe('generic DataTable<TData> reusability & realtime stability', () => {
  it('renders skeleton rows when loading with empty data', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h(DataTable<ServiceNode>, {
          columns: serviceColumns,
          data: [],
          loading: true,
          skeletonRows: 4,
        }),
    });
    app.mount(host);

    const rows = host.querySelectorAll('tbody tr');
    expect(rows.length).toBe(4);
    expect(host.querySelectorAll('tbody td .animate-pulse').length).toBe(12);

    app.unmount();
    host.remove();
  });

  it('preserves active pageIndex on SSE/realtime cell updates by default (autoResetPageIndex = false)', async () => {
    const nodes = ref<ServiceNode[]>(makeSeedNodes(25));
    const host = document.createElement('div');
    document.body.append(host);

    let tableApi: any;
    const app = createApp({
      render: () =>
        h(
          DataTable<ServiceNode>,
          {
            columns: serviceColumns,
            data: nodes.value,
            rowKey: 'nodeId',
            initialPageSize: 10,
          },
          {
            toolbar: ({ table }: any) => {
              tableApi = table;
              return null;
            },
          },
        ),
    });
    app.mount(host);

    expect(host.textContent).toContain('Page 1 of 3');
    expect(host.textContent).toContain('NODE-1');

    // Navigate to Page 2 (rows NODE-11 .. NODE-20)
    tableApi.setPageIndex(1);
    await nextTick();
    expect(host.textContent).toContain('Page 2 of 3');
    expect(
      host.querySelector('[data-testid="status-NODE-12"]')?.textContent,
    ).toBe('healthy');

    // Simulate SSE status mutation on NODE-12
    nodes.value = nodes.value.map((n) =>
      n.nodeId === 'NODE-12' ? { ...n, status: 'degraded' } : n,
    );
    await nextTick();

    // Must remain on Page 2 AND reflect updated cell value immediately
    expect(host.textContent).toContain('Page 2 of 3');
    expect(
      host.querySelector('[data-testid="status-NODE-12"]')?.textContent,
    ).toBe('degraded');

    app.unmount();
    host.remove();
  });

  it('supports server-side manualPagination with rowCount and controlled pagination updates', async () => {
    const onPaginationChange = vi.fn();
    const pageSlice = makeSeedNodes(10);
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp({
      render: () =>
        h(DataTable<ServiceNode>, {
          columns: serviceColumns,
          data: pageSlice,
          rowKey: 'nodeId',
          manualPagination: true,
          rowCount: 120,
          pagination: { pageIndex: 0, pageSize: 10 },
          'onUpdate:pagination': onPaginationChange,
        }),
    });
    app.mount(host);

    expect(host.textContent).toContain('120');
    expect(host.textContent).toContain('total row(s)');
    expect(host.textContent).toContain('Page 1 of 12');

    const nextBtn = [...host.querySelectorAll('button')].find((btn) =>
      btn.textContent?.includes('Go to next page'),
    );
    nextBtn?.click();
    await nextTick();

    expect(onPaginationChange).toHaveBeenCalledWith({
      pageIndex: 1,
      pageSize: 10,
    });

    app.unmount();
    host.remove();
  });

  it('renders unified Filter menu trigger dot and removable active filter chips', async () => {
    const nodes = ref<ServiceNode[]>(makeSeedNodes(6));
    const onReset = vi.fn();
    const filterFields = [
      {
        columnId: 'region',
        options: [
          { label: 'Singapore', value: 'ap-southeast-1' },
          { label: 'Frankfurt', value: 'eu-central-1' },
          { label: 'Tokyo', value: 'ap-northeast-1' },
        ],
        title: 'Region',
      },
      {
        columnId: 'status',
        options: [
          { label: 'Healthy', value: 'healthy' },
          { label: 'Degraded', value: 'degraded' },
        ],
        title: 'Status',
      },
    ];

    const host = document.createElement('div');
    document.body.append(host);

    let tableApi: any;
    const app = createApp({
      render: () =>
        h(
          DataTable<ServiceNode>,
          {
            columns: serviceColumns,
            data: nodes.value,
            rowKey: 'nodeId',
          },
          {
            toolbar: ({ table }: any) => {
              tableApi = table;
              return h('div', [
                h(DataTableFilterMenu, { fields: filterFields, table }),
                h(DataTableActiveFilters, {
                  fields: filterFields,
                  onReset,
                  table,
                }),
              ]);
            },
          },
        ),
    });
    app.mount(host);
    await nextTick();

    const trigger = host.querySelector(
      '[data-testid="data-table-filter-trigger"]',
    );
    expect(trigger?.textContent).toContain('common.filter');
    expect(
      trigger?.querySelector('[data-testid="data-table-filter-active-dot"]'),
    ).toBeNull();
    expect(
      host.querySelector('[data-testid="data-table-active-filters"]'),
    ).toBeNull();

    tableApi
      .getColumn('region')
      ?.setFilterValue(['ap-southeast-1', 'eu-central-1']);
    await nextTick();

    expect(
      trigger?.querySelector('[data-testid="data-table-filter-active-dot"]'),
    ).not.toBeNull();
    const chipsBar = host.querySelector(
      '[data-testid="data-table-active-filters"]',
    );
    expect(chipsBar).not.toBeNull();
    expect(chipsBar?.textContent).toContain('Region:');
    expect(chipsBar?.textContent).toContain('Singapore, Frankfurt');
    expect(chipsBar?.textContent).not.toContain('+1');

    tableApi
      .getColumn('region')
      ?.setFilterValue(['ap-southeast-1', 'eu-central-1', 'ap-northeast-1']);
    await nextTick();

    expect(chipsBar?.textContent).toContain('Singapore, Frankfurt');
    expect(chipsBar?.textContent).toContain('+1');
    expect(
      chipsBar?.querySelector('[data-testid="active-filters-clear"]'),
    ).toBeNull();

    tableApi.getColumn('status')?.setFilterValue(['healthy']);
    await nextTick();

    const bulkClearBtn = chipsBar?.querySelector(
      '[data-testid="active-filters-clear"]',
    ) as HTMLButtonElement | null;
    expect(bulkClearBtn).not.toBeNull();
    bulkClearBtn?.click();
    await nextTick();

    expect(
      host.querySelector('[data-testid="data-table-active-filters"]'),
    ).toBeNull();
    expect(onReset).not.toHaveBeenCalled();

    tableApi.getColumn('region')?.setFilterValue(['ap-southeast-1']);
    await nextTick();

    const clearChipBtn = host.querySelector(
      '[data-testid="active-filter-clear"]',
    ) as HTMLButtonElement | null;
    expect(clearChipBtn).not.toBeNull();
    clearChipBtn?.click();
    await nextTick();

    expect(
      host.querySelector('[data-testid="data-table-active-filters"]'),
    ).toBeNull();

    app.unmount();
    host.remove();
  });

  it('supports column resize handles, double-click reset, view options reset, and localStorage persistence', async () => {
    const storageKey = 'test:data-table:persist';
    const backing = new Map<string, string>();
    const originalStorage = Object.getOwnPropertyDescriptor(
      window,
      'localStorage',
    );
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => backing.get(key) ?? null,
        removeItem: (key: string) => {
          backing.delete(key);
        },
        setItem: (key: string, val: string) => {
          backing.set(key, val);
        },
      },
    });

    try {
      const mountTable = (optionsOpen = false) => {
        const host = document.createElement('div');
        document.body.append(host);
        let tableApi: any;
        let currentDensity: any;
        const app = createApp({
          render: () =>
            h(
              DataTable<ServiceNode>,
              {
                columns: serviceColumns,
                data: makeSeedNodes(15),
                initialColumnVisibility: { status: true },
                rowKey: 'nodeId',
                storageKey,
              },
              {
                toolbar: ({ density, setDensity, table }: any) => {
                  tableApi = table;
                  currentDensity = { density, setDensity };
                  return h(DataTableViewOptions, { open: optionsOpen, table });
                },
              },
            ),
        });
        app.mount(host);
        return { app, currentDensity, host, tableApi };
      };

      const first = mountTable();
      const handles = first.host.querySelectorAll(
        '[data-testid="column-resize-handle"]',
      );
      expect(handles.length).toBe(3);

      // Simulate resizing 'nodeId', hiding 'region', changing density & pageSize
      first.tableApi.setColumnSizing({ nodeId: 280 });
      first.tableApi.getColumn('region')?.toggleVisibility(false);
      first.tableApi.setPageSize(20);
      first.currentDensity.setDensity('compact');
      await nextTick();
      await nextTick();

      const firstHeader = first.host.querySelector('th');
      expect(firstHeader?.style.width).toBe('280px');
      expect(first.host.textContent).not.toContain('Region');

      // Double-click resize handle resets nodeId back to fluid sizing
      const firstHandle = first.host.querySelector(
        '[data-testid="column-resize-handle"]',
      );
      firstHandle?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await nextTick();
      expect(first.host.querySelector('th')?.style.width).toBe('');

      // Set sizing again so we verify persistence across remount
      first.tableApi.setColumnSizing({ nodeId: 240 });
      await nextTick();
      await nextTick();

      first.app.unmount();
      first.host.remove();

      // Remount with same storageKey & open Columns menu -> verify restored state + Reset columns
      const second = mountTable(true);
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve, 20));
      await nextTick();
      expect(second.tableApi.atoms.pagination.get().pageSize).toBe(20);
      expect(second.host.querySelector('th')?.style.width).toBe('240px');
      expect(second.host.textContent).not.toContain('Region');
      expect(second.currentDensity.density).toBe('compact');

      expect(
        second.host.querySelector('[data-testid="data-table-columns-trigger"]'),
      ).not.toBeNull();

      const resetBtn = document.body.querySelector<HTMLElement>(
        '[data-testid="data-table-reset-columns"]',
      );
      expect(resetBtn).not.toBeNull();
      resetBtn?.click();
      await nextTick();
      await nextTick();

      expect(second.host.querySelector('th')?.style.width).toBe('');
      expect(second.host.textContent).toContain('Region');

      second.app.unmount();
      second.host.remove();
    } finally {
      if (originalStorage) {
        Object.defineProperty(window, 'localStorage', originalStorage);
      }
    }
  });

  it('DataTableToolbar updates search column, handles / shortcut safely, and renders filters-extra slot', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const data = ref(makeSeedNodes(3));
    let exposedTable: any;

    const app = createApp({
      render: () =>
        h(
          DataTable<ServiceNode>,
          {
            columns: serviceColumns,
            data: data.value,
          },
          {
            toolbar: ({ table, density, setDensity }: any) => {
              exposedTable = table;
              return h(
                DataTableToolbar<ServiceNode>,
                {
                  density,
                  fields: [
                    {
                      columnId: 'status',
                      options: [{ label: 'Healthy', value: 'healthy' }],
                      title: 'Status',
                    },
                  ],
                  'onUpdate:density': setDensity,
                  searchColumnId: 'nodeId',
                  searchPlaceholder: 'Filter nodes...',
                  table,
                },
                {
                  'filters-extra': () =>
                    h('span', { 'data-testid': 'extra-pin' }, 'Pinned'),
                },
              );
            },
          },
        ),
    });

    app.mount(host);
    await nextTick();
    await nextTick();

    expect(host.querySelector('[data-testid="extra-pin"]')?.textContent).toBe(
      'Pinned',
    );
    const input = host.querySelector<HTMLInputElement>(
      'input[placeholder="Filter nodes..."]',
    );
    expect(input).not.toBeNull();
    if (input) {
      input.value = 'NODE-2';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await nextTick();
      expect(exposedTable.getColumn('nodeId')?.getFilterValue()).toBe('NODE-2');

      const clearBtn = host.querySelector<HTMLButtonElement>(
        'button[title="common.clear"]',
      );
      clearBtn?.click();
      await nextTick();
      expect(exposedTable.getColumn('nodeId')?.getFilterValue()).toBeUndefined();
    }

    app.unmount();
    host.remove();
  });

  it('DataTableBulkBar shows when count > 0, clears on Escape, and skips Escape inside open dialogs', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const count = ref(0);
    const onClear = vi.fn();

    const app = createApp({
      render: () =>
        h(
          DataTableBulkBar,
          {
            count: count.value,
            onClear,
            selectedLabel: 'selected',
          },
          {
            default: () => h('button', { type: 'button' }, 'Delete'),
          },
        ),
    });

    app.mount(host);
    await nextTick();
    expect(host.textContent).not.toContain('selected');

    count.value = 2;
    await nextTick();
    expect(host.textContent).toContain('2');
    expect(host.textContent).toContain('Delete');

    // Open dialog blocks Escape propagation to bulk clear
    const dialog = document.createElement('div');
    dialog.setAttribute('data-state', 'open');
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClear).not.toHaveBeenCalled();

    dialog.remove();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClear).toHaveBeenCalledTimes(1);

    app.unmount();
    host.remove();
  });

  it('includesFilterFn matches stringified column values', () => {
    const row = { getValue: (id: string) => (id === 'status' ? 'online' : 42) };
    expect(includesFilterFn(row, 'status', ['online', 'offline'])).toBe(true);
    expect(includesFilterFn(row, 'status', ['offline'])).toBe(false);
    expect(includesFilterFn(row, 'code', ['42'])).toBe(true);
  });
});

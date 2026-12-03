import type { DataTableFeatures } from '../features';

import { createApp, h, nextTick } from 'vue';

import { createColumnHelper } from '@tanstack/vue-table';
import { describe, expect, it, vi } from 'vitest';

import DataTableToolbar from '../data-table-toolbar.vue';
import DataTable from '../data-table.vue';

interface RowItem {
  id: string;
  name: string;
}

const helper = createColumnHelper<DataTableFeatures, RowItem>();
const columns = helper.columns([
  helper.accessor('id', { header: 'ID', cell: ({ row }) => row.original.id }),
  helper.accessor('name', {
    header: 'Name',
    cell: ({ row }) => row.original.name,
  }),
]);

function mountToolbar(props: Record<string, unknown> = {}, extraSlot?: () => any) {
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(
        DataTable<RowItem>,
        { columns, data: [{ id: '1', name: 'Alpha' }], rowKey: 'id' },
        {
          toolbar: ({
            density,
            setDensity,
            table,
          }: {
            density: 'comfortable' | 'compact' | 'normal';
            setDensity: (v: 'comfortable' | 'compact' | 'normal') => void;
            table: any;
          }) =>
            h(
              DataTableToolbar,
              {
                density,
                fields: [],
                searchColumnId: 'name',
                searchPlaceholder: 'Filter...',
                table,
                'onUpdate:density': setDensity,
                ...props,
              },
              extraSlot ? { 'actions-extra': extraSlot } : undefined,
            ),
        },
      ),
  });
  app.mount(host);
  return {
    host,
    cleanup: () => {
      app.unmount();
      host.remove();
    },
  };
}

describe('DataTableToolbar top-right utility actions', () => {
  it('omits Refresh, Import CSV, and Export CSV when callbacks are absent', async () => {
    const { host, cleanup } = mountToolbar();
    await nextTick();

    expect(host.querySelector('[data-testid="data-table-refresh"]')).toBeNull();
    expect(
      host.querySelector('[data-testid="data-table-import-csv"]'),
    ).toBeNull();
    expect(
      host.querySelector('[data-testid="data-table-export-csv"]'),
    ).toBeNull();
    expect(
      host.querySelector('[data-testid="data-table-columns-trigger"]'),
    ).not.toBeNull();

    cleanup();
  });

  it('renders and invokes Refresh, Import CSV, Export CSV, and #actions-extra', async () => {
    const onRefresh = vi.fn();
    const onImportCsv = vi.fn();
    const onExportCsv = vi.fn();

    const { host, cleanup } = mountToolbar(
      { onRefresh, onImportCsv, onExportCsv },
      () => h('button', { 'data-testid': 'custom-extra-btn' }, 'Custom'),
    );
    await nextTick();

    host
      .querySelector<HTMLButtonElement>('[data-testid="data-table-refresh"]')
      ?.click();
    host
      .querySelector<HTMLButtonElement>('[data-testid="data-table-import-csv"]')
      ?.click();
    host
      .querySelector<HTMLButtonElement>('[data-testid="data-table-export-csv"]')
      ?.click();

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onImportCsv).toHaveBeenCalledTimes(1);
    expect(onExportCsv).toHaveBeenCalledTimes(1);
    expect(
      host.querySelector('[data-testid="custom-extra-btn"]'),
    ).not.toBeNull();

    cleanup();
  });

  it('disables Refresh while refreshing and disables all utility actions when actionsDisabled is true', async () => {
    const onRefresh = vi.fn();
    const onImportCsv = vi.fn();
    const onExportCsv = vi.fn();

    const { host, cleanup } = mountToolbar({
      actionsDisabled: true,
      refreshing: true,
      onRefresh,
      onImportCsv,
      onExportCsv,
    });
    await nextTick();

    const refreshBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="data-table-refresh"]',
    );
    const importBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="data-table-import-csv"]',
    );
    const exportBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="data-table-export-csv"]',
    );

    expect(refreshBtn?.disabled).toBe(true);
    expect(importBtn?.disabled).toBe(true);
    expect(exportBtn?.disabled).toBe(true);
    expect(refreshBtn?.querySelector('[role="status"]')).not.toBeNull();

    cleanup();
  });
});

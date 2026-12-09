import type { OperonVxeGridExpose, VxeGridProps } from '@operon/common-ui';

import type { WorkerNodeRow } from '../types';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { OperonVxeGrid, setupOperonVxeTable } from '@operon/common-ui';

import { describe, expect, it, vi } from 'vitest';

import WorkerNodesView from '../index.vue';
import { createWorkerNodesMockApi, generateWorkerNodes } from '../mock-api';
import { createWorkerNodesGridOptions } from '../schema';
import { useWorkerNodes } from '../use-worker-nodes';

vi.mock('#/locales', () => ({
  $t: (key: string) => key,
}));

function requireItem<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Expected ${label} to be defined`);
  }
  return value;
}

describe('workerNodes page, mock API, and dirty save flow', () => {
  it('generates 5000 datasets and supports filtered pagination + batch/row save', async () => {
    const generated = generateWorkerNodes(5000);
    expect(generated).toHaveLength(5000);
    expect(generated[0]?.id).toBe('node-0001');

    const api = createWorkerNodesMockApi({ delayMs: 0, initialSize: 5000 });
    const page1 = await api.fetchNodes({
      keyword: 'Stealth',
      page: 1,
      pageSize: 50,
    });
    expect(page1.items.length).toBeGreaterThan(0);
    expect(page1.items.every((item) => item.name.includes('Stealth'))).toBe(
      true,
    );

    const target = requireItem(page1.items[0], 'first fetched item');
    const saved = await api.saveRow({ ...target, name: 'Updated Edge' });
    expect(saved.name).toBe('Updated Edge');

    const refetched = await api.fetchNodes({
      keyword: 'Updated Edge',
      page: 1,
      pageSize: 10,
    });
    expect(refetched.total).toBe(1);
  });

  it('configures checkbox bulk, Excel navigation/selection, fixed columns, and footer summary in schema', () => {
    const sampleRows: WorkerNodeRow[] = [
      {
        concurrency: 12,
        enabled: true,
        id: 'node-1',
        name: 'Alpha',
        region: 'us-east',
        tier: 'enterprise',
        updatedAt: '2026-12-03',
      },
      {
        concurrency: 8,
        enabled: false,
        id: 'node-2',
        name: 'Beta',
        region: 'eu-west',
        tier: 'pro',
        updatedAt: '2026-12-03',
      },
    ];
    const options = createWorkerNodesGridOptions({
      data: sampleRows,
      isRowDirty: () => false,
      onCellChange: vi.fn(),
      onDeleteRow: vi.fn(),
      onRevertRow: vi.fn(),
      onSaveRow: vi.fn(),
      t: (key) => key,
    });

    expect(options.virtualYConfig).toEqual({ enabled: true, gt: 50 });
    expect(options.height).toBe('100%');
    expect(options.keepSource).toBe(true);
    expect(options.columns?.[0]).toMatchObject({
      fixed: 'left',
      type: 'checkbox',
    });
    expect(options.columns?.find((col) => col.field === 'name')?.fixed).toBe(
      'left',
    );
    const actionsCol = options.columns?.find((col) => col.field === 'actions');
    expect(actionsCol?.fixed).toBe('right');
    expect(actionsCol?.cellRender?.name).toBe('ShadcnRowActions');
    expect(options.checkboxConfig).toEqual({ highlight: true, range: true });
    expect(options.editConfig?.trigger).toBe('dblclick');
    expect(options.mouseConfig).toEqual({ selected: true });
    expect(options.keyboardConfig).toEqual({
      isArrow: true,
      isDel: true,
      isEdit: true,
      isEnter: true,
      isEsc: true,
      isTab: true,
    });
    expect(options.showFooter).toBe(true);

    const footerResult = options.footerMethod?.({
      $gantt: null,
      $grid: null,
      $table: {} as never,
      columns: (options.columns ?? []) as never,
      data: sampleRows,
    });
    expect(footerResult?.[0]).toContain('page.workerNodes.footer.total (2)');
    expect(footerResult?.[0]).toContain('20');
    expect(footerResult?.[0]).toContain('1/2');
  });

  it(
    'tracks dirty rows accurately, skips clean saves, reverts, and clears dirty on reloadRow',
    { timeout: 15_000 },
    async () => {
      const storageKey = `test-worker-nodes-${Date.now()}`;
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
          setItem: (key: string, value: string) => {
            backing.set(key, value);
          },
        },
      });
      const container = document.createElement('div');
      document.body.append(container);

      const gridRef = ref<null | OperonVxeGridExpose<WorkerNodeRow>>(null);
      let state!: ReturnType<typeof useWorkerNodes>;

      const Host = defineComponent({
        setup() {
          state = useWorkerNodes(gridRef, {
            autoFetch: false,
            delayMs: 0,
            initialSize: 100,
            storageKey,
          });
          return () =>
            h(OperonVxeGrid, {
              onCheckboxChange: state.onCheckboxChange,
              onEditClosed: state.onEditClosed,
              onKeydownEnd: state.onCellChange,
              options: state.gridOptions.value as VxeGridProps,
              ref: gridRef,
            });
        },
      });

      const app = createApp(Host);
      setupOperonVxeTable(app);

      try {
        app.mount(container);
        await state.loadPage();
        await nextTick();

        expect(state.dirtyCount.value).toBe(0);
        expect(await state.saveChanges()).toBe(false);

        const firstRow = requireItem(
          state.gridOptions.value.data?.[0],
          'row 0',
        );
        const secondRow = requireItem(
          state.gridOptions.value.data?.[1],
          'row 1',
        );

        const originalName = firstRow.name;
        firstRow.name = 'Dirty Worker One';
        expect(state.syncDirtyState()).toBe(1);
        expect(state.isRowDirty(firstRow)).toBe(true);
        expect(state.isRowDirty(secondRow)).toBe(false);

        await state.revertRow(firstRow);
        expect(firstRow.name).toBe(originalName);
        expect(state.dirtyCount.value).toBe(0);

        firstRow.name = 'Dirty Worker Saved Individually';
        secondRow.concurrency = 42;
        expect(state.syncDirtyState()).toBe(2);

        expect(await state.saveRow(firstRow)).toBe(true);
        expect(state.dirtyCount.value).toBe(1);
        expect(state.isRowDirty(firstRow)).toBe(false);
        expect(state.isRowDirty(secondRow)).toBe(true);

        expect(await state.saveChanges()).toBe(true);
        expect(state.dirtyCount.value).toBe(0);

        const grid = requireItem(gridRef.value?.getGrid() ?? undefined, 'grid');
        await grid.setCheckboxRow([firstRow, secondRow], true);
        state.onCheckboxChange();
        expect(state.selectedCount.value).toBe(2);
        expect(state.bulkActions.value).toHaveLength(2);
        expect(
          state.bulkActions.value
            .flatMap((group) => group.items)
            .every((item) => item.icon === undefined),
        ).toBe(true);

        expect(
          await state.batchUpdate((row) => ({ ...row, enabled: false })),
        ).toBe(true);
        expect(state.selectedCount.value).toBe(0);
        expect(state.dirtyCount.value).toBe(0);
        expect(firstRow.enabled).toBe(false);
        expect(secondRow.enabled).toBe(false);

        await grid.setCheckboxRow([firstRow], true);
        state.onCheckboxChange();
        expect(state.selectedCount.value).toBe(1);
        expect(await state.deleteSelected()).toBe(true);
        expect(state.selectedCount.value).toBe(0);
        expect(state.totalRows.value).toBe(99);

        const reloadedFirst = requireItem(
          state.gridOptions.value.data?.[0],
          'reloaded row 0',
        );
        reloadedFirst.name = 'x';
        expect(state.syncDirtyState()).toBe(1);
        await grid.setCheckboxRow([reloadedFirst], true);
        state.onCheckboxChange();
        expect(
          await state.batchUpdate((row) => ({ ...row, enabled: false })),
        ).toBe(false);
        expect(state.dirtyCount.value).toBe(1);
        await state.discardChanges();
        expect(state.dirtyCount.value).toBe(0);
        await grid.clearCheckboxRow();
        state.onCheckboxChange();

        await state.deleteRow(reloadedFirst);
        expect(state.totalRows.value).toBe(98);

        state.setDensity('compact');
        await state.toggleColumn('tier', false);
        state.setPageSize(50);
        await state.loadPage();
        expect(state.infiniteScroll.value).toBe(true);
        expect(state.gridOptions.value.data).toHaveLength(50);
        await state.loadMore();
        expect(state.gridOptions.value.data).toHaveLength(98);
        expect(grid.getTableData().fullData).toHaveLength(98);
        await state.refresh();
        expect(state.currentPage.value).toBe(1);
        expect(state.gridOptions.value.data).toHaveLength(50);
        state.toggleInfiniteScroll();
        await nextTick();
        expect(state.infiniteScroll.value).toBe(false);

        expect(state.contextMenuEnabled.value).toBe(true);
        expect(state.gridOptions.value.menuConfig?.enabled).toBe(true);
        state.toggleContextMenu();
        await nextTick();
        expect(state.contextMenuEnabled.value).toBe(false);
        expect(state.gridOptions.value.menuConfig?.enabled).toBe(false);

        const gridRef2 = ref<null | OperonVxeGridExpose<WorkerNodeRow>>(null);
        const restored = useWorkerNodes(gridRef2, {
          autoFetch: false,
          delayMs: 0,
          initialSize: 100,
          storageKey,
        });
        expect(restored.density.value).toBe('compact');
        expect(restored.pageSize.value).toBe(50);
        expect(restored.infiniteScroll.value).toBe(false);
        expect(restored.contextMenuEnabled.value).toBe(false);
        expect(restored.columnVisibility.tier).toBe(false);
      } finally {
        if (originalStorage) {
          Object.defineProperty(window, 'localStorage', originalStorage);
        }
        app.unmount();
        container.remove();
      }
    },
  );

  it('mounts minimal WorkerNodes view with icon-only ButtonGroup and no dataset-scale dropdown', async () => {
    const container = document.createElement('div');
    document.body.append(container);

    const app = createApp(WorkerNodesView);
    app.config.globalProperties.$t = (key: string) => key;
    setupOperonVxeTable(app);

    try {
      app.mount(container);
      await nextTick();

      const saveBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="worker-nodes-save"]',
      );
      const discardBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="worker-nodes-discard"]',
      );
      expect(saveBtn).not.toBeNull();
      expect(saveBtn?.disabled).toBe(true);
      expect(discardBtn).not.toBeNull();
      expect(discardBtn?.disabled).toBe(true);
      expect(
        container.querySelector('[data-testid="vxe-toolbar-density"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="vxe-demo-dataset-scale"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="worker-nodes-dirty-badge"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="vxe-bulk-trigger"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="vxe-toolbar-infinite-scroll"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="vxe-toolbar-context-menu"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('.vxe-pager, [data-testid="vxe-pagination"]'),
      ).toBeNull();
    } finally {
      app.unmount();
      container.remove();
    }
  });
});

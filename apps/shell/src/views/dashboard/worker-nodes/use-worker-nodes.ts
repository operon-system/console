import type { Ref } from 'vue';

import type {
  OperonVxeGridExpose,
  TableFilterField,
  VxeColumnToggleConfig,
} from '@operon/common-ui';

import type { WorkerNodeRow } from './types';

import { computed } from 'vue';

import { useOperonVxeTable } from '@operon/common-ui';

import { $t } from '#/locales';

import { createWorkerNodesMockApi } from './mock-api';
import {
  createWorkerNodesBulkActions,
  createWorkerNodesGridOptions,
  createWorkerNodesRowActions,
} from './schema';

const WORKER_NODES_STORAGE_KEY = 'operon:vxe-table:worker-nodes';

const TOGGLEABLE_COLUMNS = computed<VxeColumnToggleConfig[]>(() => [
  { field: 'name', title: $t('page.workerNodes.columns.name') },
  { field: 'region', title: $t('page.workerNodes.columns.region') },
  { field: 'tier', title: $t('page.workerNodes.columns.tier') },
  { field: 'concurrency', title: $t('page.workerNodes.columns.concurrency') },
  { field: 'enabled', title: $t('page.workerNodes.columns.enabled') },
  { field: 'updatedAt', title: $t('page.workerNodes.columns.updatedAt') },
]);

export function useWorkerNodes(
  gridRef: Ref<null | OperonVxeGridExpose<WorkerNodeRow>>,
  options?: {
    autoFetch?: boolean;
    delayMs?: number;
    initialSize?: number;
    storageKey?: string;
  },
) {
  const mockApi = createWorkerNodesMockApi({
    delayMs: options?.delayMs,
    initialSize: options?.initialSize ?? 5000,
  });

  const filterFields = computed<TableFilterField[]>(() => [
    {
      columnId: 'tier',
      options: [
        { label: $t('page.workerNodes.tiers.enterprise'), value: 'enterprise' },
        { label: $t('page.workerNodes.tiers.pro'), value: 'pro' },
        { label: $t('page.workerNodes.tiers.starter'), value: 'starter' },
      ],
      title: $t('page.workerNodes.filters.tier'),
    },
    {
      columnId: 'region',
      options: [
        { label: 'US East', value: 'us-east' },
        { label: 'EU West', value: 'eu-west' },
        { label: 'AP Southeast', value: 'ap-southeast' },
      ],
      title: $t('page.workerNodes.columns.region'),
    },
  ]);

  return useOperonVxeTable<WorkerNodeRow>({
    autoFetch: options?.autoFetch,
    bulkActions: ({ batchUpdate, clearSelection, deleteSelected }) =>
      createWorkerNodesBulkActions({
        onClear: () => void clearSelection(),
        onDelete: () => void deleteSelected(),
        onDisable: () =>
          void batchUpdate((row) => ({ ...row, enabled: false })),
        onEnable: () => void batchUpdate((row) => ({ ...row, enabled: true })),
        t: (key) => $t(key),
      }),
    columns: TOGGLEABLE_COLUMNS,
    createGridOptions: (ctx) =>
      createWorkerNodesGridOptions({
        ...ctx,
        t: (key) => $t(key),
      }),
    defaultPageSize: 200,
    deleteBatch: (rows) => mockApi.deleteBatch(rows.map((row) => row.id)),
    deleteRow: (row) => mockApi.deleteRow(row.id),
    exportFilename: 'worker-nodes',
    fetchPage: ({ filters, keyword, page, pageSize }) =>
      mockApi.fetchNodes({
        keyword,
        page,
        pageSize,
        regionFilters: filters.region,
        tierFilters: filters.tier,
      }),
    filterFields,
    gridRef,
    resolveRowActions: (ctx) =>
      createWorkerNodesRowActions({
        ...ctx,
        t: (key) => $t(key),
      }),
    saveBatch: (dirtyRows) => mockApi.saveBatch(dirtyRows),
    saveRow: (row) => mockApi.saveRow(row),
    storageKey: options?.storageKey ?? WORKER_NODES_STORAGE_KEY,
  });
}

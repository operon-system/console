import type {
  FooterMetricItem,
  TableFilterField,
  TableRowActionGroup,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { PoolProxyRecord } from '../../api/proxies';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import { Trash2, Wifi } from '@lucide/vue';

import { $t } from '../../locales';

export function createProxyToggleColumns() {
  return [
    { field: 'name', title: $t('browsers.col_profile') },
    { field: 'displayUri', title: $t('browsers.col_proxy') },
    { field: 'status', title: $t('browsers.col_status') },
  ];
}

export function createProxyFilterFields(
  items: readonly PoolProxyRecord[],
): TableFilterField[] {
  const statuses = [
    ...new Set(items.map((px) => px.status).filter(Boolean)),
  ].toSorted();
  if (statuses.length === 0) return [];
  return [
    {
      columnId: 'status',
      options: statuses.map((value) => ({ label: value, value })),
      title: $t('browsers.col_status'),
    },
  ];
}

export function createProxyGridOptions(ctx: {
  data: PoolProxyRecord[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<PoolProxyRecord> {
  return {
    columns: [
      {
        field: 'name',
        minWidth: 180,
        slots: { default: 'profile' },
        sortable: true,
        title: $t('browsers.col_profile'),
      },
      {
        field: 'displayUri',
        minWidth: 200,
        slots: { default: 'proxy' },
        sortable: true,
        title: $t('browsers.col_proxy'),
      },
      {
        field: 'status',
        minWidth: 140,
        slots: { default: 'status' },
        sortable: true,
        title: $t('browsers.col_status'),
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('browsers.col_actions'),
        width: 150,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowConfig: { isHover: true, keyField: 'id' },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: { remote: true },
  };
}

export function createProxyRowActions(
  px: PoolProxyRecord,
  callbacks: {
    isMutating: (id: string) => boolean;
    onDelete: (id: string) => void;
    onProbe: (id: string) => void;
  },
): TableRowActionGroup[] {
  const mutating = callbacks.isMutating(px.id);
  return [
    {
      id: 'primary',
      items: [
        {
          disabled: mutating,
          icon: Wifi,
          id: 'probe',
          label: $t('browsers.test_proxy_btn'),
          onSelect: () => callbacks.onProbe(px.id),
        },
      ],
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          disabled: mutating,
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => callbacks.onDelete(px.id),
        },
      ],
    },
  ];
}

export function createProxyBulkActions(
  selectedRows: PoolProxyRecord[],
  callbacks: {
    onBulkDelete: (rows: PoolProxyRecord[]) => void;
    onBulkProbe: (rows: PoolProxyRecord[]) => void;
  },
): TableRowActionGroup[] {
  return [
    {
      id: 'proxy-bulk',
      items: [
        {
          icon: Wifi,
          id: 'probe',
          label: $t('browsers.test_proxy_btn'),
          onSelect: () => callbacks.onBulkProbe(selectedRows),
        },
        {
          destructive: true,
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => callbacks.onBulkDelete(selectedRows),
        },
      ],
    },
  ];
}

export function createProxyFooterItems(
  items: readonly PoolProxyRecord[],
): FooterMetricItem[] {
  let alive = 0;
  let dead = 0;
  for (const px of items) {
    if (px.status === 'alive') alive += 1;
    else if (px.status === 'dead') dead += 1;
  }
  return [
    {
      columnId: 'status',
      filterValue: 'alive',
      icon: Wifi,
      iconClass: 'text-success',
      key: 'alive',
      label: 'Alive',
      value: alive,
    },
    {
      columnId: 'status',
      filterValue: 'dead',
      icon: Trash2,
      iconClass: 'text-destructive',
      key: 'dead',
      label: 'Dead',
      value: dead,
    },
  ];
}

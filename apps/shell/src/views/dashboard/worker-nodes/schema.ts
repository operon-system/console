import type {
  TableRowActionGroup,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { WorkerNodeRow } from './types';

export interface WorkerNodesRowActionsDeps {
  isRowDirty: (row: WorkerNodeRow) => boolean;
  onDeleteRow: (row: WorkerNodeRow) => void;
  onRevertRow: (row: WorkerNodeRow) => void;
  onSaveRow: (row: WorkerNodeRow) => void;
  row: WorkerNodeRow;
  t: (key: string) => string;
}

export function createWorkerNodesRowActions(
  deps: WorkerNodesRowActionsDeps,
): TableRowActionGroup[] {
  const { isRowDirty, onDeleteRow, onRevertRow, onSaveRow, row, t } = deps;
  const dirty = isRowDirty(row);
  return [
    {
      id: 'row-persistence',
      items: [
        {
          disabled: !dirty,
          id: 'save-row',
          label: t('page.workerNodes.actions.saveRow'),
          onSelect: () => onSaveRow(row),
        },
        {
          disabled: !dirty,
          id: 'revert-row',
          label: t('page.workerNodes.actions.revertRow'),
          onSelect: () => onRevertRow(row),
        },
      ],
    },
    {
      id: 'row-danger',
      items: [
        {
          id: 'delete-row',
          label: t('page.workerNodes.actions.deleteRow'),
          onSelect: () => onDeleteRow(row),
        },
      ],
    },
  ];
}

export interface WorkerNodesBulkActionsDeps {
  onClear: () => void;
  onDelete: () => void;
  onDisable: () => void;
  onEnable: () => void;
  t: (key: string) => string;
}

export function createWorkerNodesBulkActions(
  deps: WorkerNodesBulkActionsDeps,
): TableRowActionGroup[] {
  const { onClear, onDelete, onDisable, onEnable, t } = deps;
  return [
    {
      id: 'bulk-status',
      items: [
        {
          id: 'enable',
          label: t('page.workerNodes.bulk.enable'),
          onSelect: onEnable,
        },
        {
          id: 'disable',
          label: t('page.workerNodes.bulk.disable'),
          onSelect: onDisable,
        },
        {
          id: 'clear',
          label: t('common.clear'),
          onSelect: onClear,
        },
      ],
    },
    {
      id: 'bulk-danger',
      items: [
        {
          destructive: true,
          id: 'delete',
          label: t('page.workerNodes.bulk.delete'),
          onSelect: onDelete,
        },
      ],
    },
  ];
}

export interface WorkerNodesSchemaDeps {
  data: WorkerNodeRow[];
  density?: VxeTableDensity;
  isRowDirty: (row: WorkerNodeRow) => boolean;
  loading?: boolean;
  onCellChange: () => void;
  onDeleteRow: (row: WorkerNodeRow) => void;
  onRevertRow: (row: WorkerNodeRow) => void;
  onSaveRow: (row: WorkerNodeRow) => void;
  t: (key: string) => string;
}

const DENSITY_CELL_HEIGHT: Record<VxeTableDensity, number> = {
  comfortable: 52,
  compact: 34,
  normal: 42,
};

const DENSITY_VXE_SIZE: Record<VxeTableDensity, 'medium' | 'mini' | 'small'> = {
  comfortable: 'medium',
  compact: 'mini',
  normal: 'small',
};

const REGION_OPTIONS = [
  { label: 'US East (us-east)', value: 'us-east' },
  { label: 'EU West (eu-west)', value: 'eu-west' },
  { label: 'AP Southeast (ap-southeast)', value: 'ap-southeast' },
];

export function createWorkerNodesGridOptions(
  deps: WorkerNodesSchemaDeps,
): VxeGridProps<WorkerNodeRow> {
  const {
    data,
    density = 'normal',
    isRowDirty,
    loading = false,
    onCellChange,
    onDeleteRow,
    onRevertRow,
    onSaveRow,
    t,
  } = deps;

  return {
    align: 'left',
    border: 'default',
    cellConfig: {
      height: DENSITY_CELL_HEIGHT[density],
    },
    checkboxConfig: {
      highlight: true,
      range: true,
    },
    columnConfig: {
      resizable: true,
    },
    columns: [
      {
        align: 'center',
        fixed: 'left',
        headerAlign: 'center',
        type: 'checkbox',
        width: 44,
      },
      {
        align: 'left',
        editRender: {
          events: {
            change: onCellChange,
          },
          name: 'ShadcnInput',
          props: {
            placeholder: t('page.workerNodes.placeholders.name'),
          },
        },
        field: 'name',
        fixed: 'left',
        headerAlign: 'left',
        minWidth: 210,
        sortable: true,
        title: t('page.workerNodes.columns.name'),
      },
      {
        align: 'left',
        editRender: {
          events: {
            change: onCellChange,
          },
          name: 'ShadcnSelect',
          options: REGION_OPTIONS,
          props: {
            placeholder: t('page.workerNodes.placeholders.region'),
          },
        },
        field: 'region',
        headerAlign: 'left',
        minWidth: 195,
        title: t('page.workerNodes.columns.region'),
      },
      {
        align: 'left',
        cellRender: {
          name: 'ShadcnBadge',
          props: {
            labelMap: {
              enterprise: t('page.workerNodes.tiers.enterprise'),
              pro: t('page.workerNodes.tiers.pro'),
              starter: t('page.workerNodes.tiers.starter'),
            },
            variantMap: {
              enterprise: 'default',
              pro: 'secondary',
              starter: 'outline',
            },
          },
        },
        field: 'tier',
        headerAlign: 'left',
        title: t('page.workerNodes.columns.tier'),
        width: 120,
      },
      {
        align: 'left',
        editRender: {
          events: {
            change: onCellChange,
          },
          name: 'ShadcnInput',
          props: {
            min: 1,
            type: 'number',
          },
        },
        field: 'concurrency',
        headerAlign: 'left',
        sortable: true,
        title: t('page.workerNodes.columns.concurrency'),
        width: 130,
      },
      {
        align: 'left',
        cellRender: {
          events: {
            change: onCellChange,
          },
          name: 'ShadcnSwitch',
        },
        field: 'enabled',
        headerAlign: 'left',
        title: t('page.workerNodes.columns.enabled'),
        width: 100,
      },
      {
        align: 'left',
        field: 'updatedAt',
        headerAlign: 'left',
        minWidth: 150,
        title: t('page.workerNodes.columns.updatedAt'),
      },
      {
        align: 'left',
        cellRender: {
          name: 'ShadcnRowActions',
          props: {
            justify: 'start',
            resolveGroups: ({ row }: { row: WorkerNodeRow }) =>
              createWorkerNodesRowActions({
                isRowDirty,
                onDeleteRow,
                onRevertRow,
                onSaveRow,
                row,
                t,
              }),
            triggerLabel: t('page.workerNodes.columns.actions'),
          },
        },
        field: 'actions',
        fixed: 'right',
        headerAlign: 'left',
        title: t('page.workerNodes.columns.actions'),
        width: 84,
      },
    ],
    data,
    editConfig: {
      mode: 'cell',
      showAsterisk: false,
      showIcon: false,
      showStatus: true,
      trigger: 'dblclick',
    },
    editRules: {
      concurrency: [
        {
          required: true,
          validator: ({ cellValue }) => {
            const numeric = Number(cellValue);
            if (!Number.isFinite(numeric) || numeric < 1 || numeric > 100) {
              return new Error(
                t('page.workerNodes.validation.concurrencyRange'),
              );
            }
          },
        },
      ],
      name: [
        {
          message: t('page.workerNodes.validation.nameRequired'),
          required: true,
        },
        {
          message: t('page.workerNodes.validation.nameMinLength'),
          min: 3,
        },
      ],
    },
    footerMethod: ({ columns, data: footerRows }) => {
      const totalConcurrency = footerRows.reduce(
        (sum, row) => sum + (Number(row.concurrency) || 0),
        0,
      );
      const activeCount = footerRows.filter((row) => row.enabled).length;
      return [
        columns.map((column) => {
          switch (column.field) {
            case 'concurrency': {
              return String(totalConcurrency);
            }
            case 'enabled': {
              return `${activeCount}/${footerRows.length}`;
            }
            case 'name': {
              return `${t('page.workerNodes.footer.total')} (${footerRows.length})`;
            }
            default: {
              return '';
            }
          }
        }),
      ];
    },
    headerAlign: 'left',
    height: '100%',
    keepSource: true,
    keyboardConfig: {
      isArrow: true,
      isDel: true,
      isEdit: true,
      isEnter: true,
      isEsc: true,
      isTab: true,
    },
    loading,
    mouseConfig: {
      selected: true,
    },
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    showFooter: true,
    size: DENSITY_VXE_SIZE[density],
    stripe: false,
    virtualYConfig: {
      enabled: true,
      gt: 50,
    },
  };
}

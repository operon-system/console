import type {
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';
import type { SecretRow } from '@operon/sdk';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import { Copy, KeyRound, Trash2 } from '@lucide/vue';

import { $t } from '../locales';

export interface SecretRowCallbacks {
  onCopyName: (row: SecretRow) => void;
  onDelete: (row: SecretRow) => void;
  onUpdate: (row: SecretRow) => void;
}

export function createSecretToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'name', title: $t('secrets.col_name') },
    { field: 'value', title: $t('secrets.col_value') },
  ];
}

export function createSecretRowActionGroups(
  row: SecretRow,
  actions: SecretRowCallbacks,
): TableRowActionGroup[] {
  return [
    {
      id: 'primary',
      items: [
        {
          icon: KeyRound,
          id: 'update',
          label: $t('secrets.action_update'),
          onSelect: () => actions.onUpdate(row),
        },
        {
          icon: Copy,
          id: 'copy-name',
          label: $t('secrets.action_copy_name'),
          onSelect: () => actions.onCopyName(row),
        },
      ],
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => actions.onDelete(row),
        },
      ],
    },
  ];
}

export function createSecretsGridOptions(ctx: {
  data: SecretRow[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<SecretRow> {
  return {
    columns: [
      {
        field: 'name',
        minWidth: 240,
        slots: { default: 'name' },
        sortable: true,
        title: $t('secrets.col_name'),
      },
      {
        field: 'value',
        slots: { default: 'value' },
        title: $t('secrets.col_value'),
        width: 220,
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('secrets.col_actions'),
        width: 140,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'group/row',
    rowConfig: {
      isHover: true,
      keyField: 'name',
    },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: {
      remote: true,
    },
  };
}

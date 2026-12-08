import type {
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';
import type { AccessTokenRecord } from '@operon/sdk';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import { Ban, CheckCircle2, Clock, Copy, ShieldOff, Trash2 } from '@lucide/vue';

import { $t } from '../locales';

export interface AccessTokenRowCallbacks {
  onCopyPrefix: (row: AccessTokenRecord) => void;
  onDelete: (row: AccessTokenRecord) => void;
  onRevoke: (row: AccessTokenRecord) => void;
}

export const TOKEN_STATUS_MAP = new Map<
  string,
  {
    badgeVariant: 'destructive' | 'outline' | 'success' | 'warning';
    icon: typeof CheckCircle2;
    labelKey: string;
  }
>([
  [
    'active',
    {
      badgeVariant: 'success',
      icon: CheckCircle2,
      labelKey: 'access-tokens.status_active',
    },
  ],
  [
    'expired',
    {
      badgeVariant: 'warning',
      icon: Clock,
      labelKey: 'access-tokens.status_expired',
    },
  ],
  [
    'revoked',
    {
      badgeVariant: 'destructive',
      icon: Ban,
      labelKey: 'access-tokens.status_revoked',
    },
  ],
]);

export function createAccessTokenToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'name', title: $t('access-tokens.col_name') },
    { field: 'tokenPrefix', title: $t('access-tokens.col_prefix') },
    { field: 'status', title: $t('access-tokens.col_status') },
    { field: 'expiresAt', title: $t('access-tokens.col_expires') },
    { field: 'lastUsedAt', title: $t('access-tokens.col_last_used') },
    { field: 'createdAt', title: $t('access-tokens.col_created') },
  ];
}

export function createAccessTokenFilterFields(): TableFilterField[] {
  return [
    {
      columnId: 'status',
      icon: CheckCircle2,
      options: [
        {
          icon: CheckCircle2,
          label: $t('access-tokens.status_active'),
          value: 'active',
        },
        {
          icon: Clock,
          label: $t('access-tokens.status_expired'),
          value: 'expired',
        },
        {
          icon: Ban,
          label: $t('access-tokens.status_revoked'),
          value: 'revoked',
        },
      ],
      title: $t('access-tokens.col_status'),
    },
  ];
}

export function createAccessTokenRowActionGroups(
  row: AccessTokenRecord,
  actions: AccessTokenRowCallbacks,
): TableRowActionGroup[] {
  return [
    {
      id: 'primary',
      items: [
        {
          icon: Copy,
          id: 'copy-prefix',
          label: $t('access-tokens.action_copy_prefix'),
          onSelect: () => actions.onCopyPrefix(row),
        },
        {
          disabled: row.status !== 'active',
          icon: ShieldOff,
          id: 'revoke',
          label: $t('access-tokens.action_revoke'),
          onSelect: () => actions.onRevoke(row),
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

export function createAccessTokensGridOptions(ctx: {
  data: AccessTokenRecord[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<AccessTokenRecord> {
  return {
    columns: [
      {
        field: 'name',
        minWidth: 200,
        slots: { default: 'name' },
        sortable: true,
        title: $t('access-tokens.col_name'),
      },
      {
        field: 'tokenPrefix',
        minWidth: 160,
        slots: { default: 'tokenPrefix' },
        sortable: true,
        title: $t('access-tokens.col_prefix'),
      },
      {
        field: 'status',
        slots: { default: 'status' },
        sortable: true,
        title: $t('access-tokens.col_status'),
        width: 128,
      },
      {
        field: 'expiresAt',
        minWidth: 150,
        slots: { default: 'expiresAt' },
        sortable: true,
        title: $t('access-tokens.col_expires'),
      },
      {
        field: 'lastUsedAt',
        minWidth: 150,
        slots: { default: 'lastUsedAt' },
        sortable: true,
        title: $t('access-tokens.col_last_used'),
      },
      {
        field: 'createdAt',
        minWidth: 150,
        slots: { default: 'createdAt' },
        sortable: true,
        title: $t('access-tokens.col_created'),
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('access-tokens.col_actions'),
        width: 140,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'group/row',
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: {
      remote: true,
    },
  };
}

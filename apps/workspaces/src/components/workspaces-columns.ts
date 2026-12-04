import type {
  CsvColumn,
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { WorkspaceRecord } from '../stores/workspaces';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  Archive,
  Ban,
  Building2,
  CheckCircle2,
  Copy,
  ExternalLink,
  HardDrive,
  Layers,
  Pencil,
  Trash2,
} from '@lucide/vue';

import { $t } from '../locales';

export interface WorkspaceRowCallbacks {
  onActivate: (workspace: WorkspaceRecord) => void;
  onCopyId: (workspace: WorkspaceRecord) => void;
  onDelete: (workspace: WorkspaceRecord) => void;
  onDetail: (workspace: WorkspaceRecord) => void;
  onEdit: (workspace: WorkspaceRecord) => void;
}

export const WORKSPACE_CSV_COLUMNS: readonly CsvColumn<WorkspaceRecord>[] = [
  { key: 'id' },
  { key: 'name' },
  { key: 'slug' },
  { key: 'plan' },
  { key: 'status' },
  { key: 'updatedAt' },
];

export const WORKSPACE_STATUS_MAP = new Map<
  string,
  { badgeClass: string; icon: typeof CheckCircle2; labelKey: string }
>([
  [
    'active',
    {
      badgeClass: 'border-success/30 bg-success/10 text-success',
      icon: CheckCircle2,
      labelKey: 'workspaces.status_active',
    },
  ],
  [
    'archived',
    {
      badgeClass: 'border-border bg-muted text-muted-foreground',
      icon: Archive,
      labelKey: 'workspaces.status_archived',
    },
  ],
  [
    'suspended',
    {
      badgeClass: 'border-warning/30 bg-warning/10 text-warning',
      icon: Ban,
      labelKey: 'workspaces.status_suspended',
    },
  ],
]);

export function createWorkspaceToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'slug', title: $t('workspaces.col_slug') },
    { field: 'plan', title: $t('workspaces.col_plan') },
    { field: 'status', title: $t('workspaces.col_status') },
    { field: 'id', title: $t('workspaces.col_id') },
    { field: 'updatedAt', title: $t('workspaces.col_updated') },
  ];
}

export function createWorkspaceFilterFields(): TableFilterField[] {
  return [
    {
      columnId: 'status',
      icon: CheckCircle2,
      options: [
        {
          icon: CheckCircle2,
          label: $t('workspaces.status_active'),
          value: 'active',
        },
        {
          icon: Archive,
          label: $t('workspaces.status_archived'),
          value: 'archived',
        },
        {
          icon: Ban,
          label: $t('workspaces.status_suspended'),
          value: 'suspended',
        },
      ],
      title: $t('workspaces.col_status'),
    },
    {
      columnId: 'plan',
      icon: Layers,
      options: [
        {
          icon: HardDrive,
          label: $t('workspaces.plan_local'),
          value: 'local',
        },
        {
          icon: Building2,
          label: $t('workspaces.plan_free'),
          value: 'free',
        },
        {
          icon: Building2,
          label: $t('workspaces.plan_pro'),
          value: 'pro',
        },
        {
          icon: Building2,
          label: $t('workspaces.plan_enterprise'),
          value: 'enterprise',
        },
      ],
      title: $t('workspaces.col_plan'),
    },
  ];
}

export function createWorkspaceRowActionGroups(
  workspace: WorkspaceRecord,
  activeWorkspaceId: string,
  actions: WorkspaceRowCallbacks,
): TableRowActionGroup[] {
  const isActive = workspace.id === activeWorkspaceId;
  const isDefault = workspace.id === 'local-default';

  return [
    {
      id: 'primary',
      items: [
        {
          disabled: isActive || workspace.status !== 'active',
          icon: CheckCircle2,
          id: 'activate',
          label: $t('common.activate'),
          onSelect: () => actions.onActivate(workspace),
        },
        {
          icon: ExternalLink,
          id: 'detail',
          label: $t('common.detail'),
          onSelect: () => actions.onDetail(workspace),
        },
        {
          icon: Pencil,
          id: 'edit',
          label: $t('common.edit'),
          onSelect: () => actions.onEdit(workspace),
        },
        {
          icon: Copy,
          id: 'copy-id',
          label: $t('workspaces.copy_workspace_id'),
          onSelect: () => actions.onCopyId(workspace),
        },
      ],
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          disabled: isDefault,
          icon: Trash2,
          id: 'delete',
          label: $t('common.delete'),
          onSelect: () => actions.onDelete(workspace),
        },
      ],
    },
  ];
}

export function createWorkspacesGridOptions(ctx: {
  data: WorkspaceRecord[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<WorkspaceRecord> {
  return {
    checkboxConfig: {
      highlight: true,
    },
    columns: [
      { type: 'checkbox', width: 42 },
      {
        field: 'name',
        minWidth: 220,
        slots: { default: 'name' },
        sortable: true,
        title: $t('workspaces.col_name'),
      },
      {
        field: 'slug',
        minWidth: 150,
        slots: { default: 'slug' },
        sortable: true,
        title: $t('workspaces.col_slug'),
      },
      {
        field: 'plan',
        slots: { default: 'plan' },
        sortable: true,
        title: $t('workspaces.col_plan'),
        width: 112,
      },
      {
        field: 'status',
        slots: { default: 'status' },
        sortable: true,
        title: $t('workspaces.col_status'),
        width: 128,
      },
      {
        field: 'id',
        minWidth: 168,
        slots: { default: 'id' },
        sortable: true,
        title: $t('workspaces.col_id'),
      },
      {
        align: 'right',
        field: 'updatedAt',
        headerAlign: 'right',
        slots: { default: 'updatedAt' },
        sortable: true,
        title: $t('workspaces.col_updated'),
        width: 156,
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('workspaces.col_actions'),
        width: 148,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'group/row cursor-pointer',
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

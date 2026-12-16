import type {
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';
import type { ActionBlockDto, WorkflowDefinitionDto } from '@operon/sdk';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import { Play, Trash2 } from '@lucide/vue';

import { $t } from '../locales';

export interface WorkflowRowCallbacks {
  canRun: () => boolean;
  onDelete: (row: WorkflowDefinitionDto) => void;
  onRun: (row: WorkflowDefinitionDto) => void;
}

export function createWorkflowToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'name', title: $t('workflows.colName') },
    { field: 'slug', title: $t('workflows.colSlug') },
    { field: 'stages', title: $t('workflows.colStages') },
    { field: 'maxConcurrency', title: $t('workflows.colConcurrency') },
    { field: 'failClosed', title: $t('workflows.colFailClosed') },
    { field: 'updatedAt', title: $t('workflows.colUpdated') },
  ];
}

export function createWorkflowRowActionGroups(
  row: WorkflowDefinitionDto,
  callbacks: WorkflowRowCallbacks,
): TableRowActionGroup[] {
  return [
    {
      id: 'primary',
      items: [
        {
          disabled: !callbacks.canRun(),
          icon: Play,
          id: 'run',
          label: $t('workflows.runSelectedAction'),
          onSelect: () => callbacks.onRun(row),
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
          label: $t('workflows.deleteLabel'),
          onSelect: () => callbacks.onDelete(row),
        },
      ],
    },
  ];
}

export function createWorkflowsGridOptions(ctx: {
  data: WorkflowDefinitionDto[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<WorkflowDefinitionDto> {
  return {
    columns: [
      {
        field: 'name',
        minWidth: 180,
        slots: { default: 'name' },
        sortable: true,
        title: $t('workflows.colName'),
      },
      {
        field: 'slug',
        minWidth: 140,
        slots: { default: 'slug' },
        sortable: true,
        title: $t('workflows.colSlug'),
      },
      {
        align: 'center',
        field: 'stages',
        slots: { default: 'stages' },
        title: $t('workflows.colStages'),
        width: 96,
      },
      {
        align: 'center',
        field: 'maxConcurrency',
        sortable: true,
        title: $t('workflows.colConcurrency'),
        width: 112,
      },
      {
        align: 'center',
        field: 'failClosed',
        slots: { default: 'failClosed' },
        title: $t('workflows.colFailClosed'),
        width: 120,
      },
      {
        field: 'updatedAt',
        minWidth: 150,
        slots: { default: 'updatedAt' },
        sortable: true,
        title: $t('workflows.colUpdated'),
      },
      {
        align: 'right',
        fixed: 'right',
        headerAlign: 'right',
        resizable: false,
        slots: { default: 'actions' },
        title: $t('workflows.colActions'),
        width: 140,
      },
    ],
    data: ctx.data,
    loading: ctx.loading,
    rowConfig: { isHover: true, keyField: 'id' },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
  };
}

export function createActionBlocksGridOptions(ctx: {
  data: ActionBlockDto[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<ActionBlockDto> {
  return {
    columns: [
      {
        field: 'uniqueId',
        minWidth: 170,
        slots: { default: 'uniqueId' },
        sortable: true,
        title: $t('workflows.colUniqueId'),
      },
      {
        field: 'name',
        minWidth: 160,
        sortable: true,
        title: $t('workflows.colName'),
      },
      {
        field: 'domainPattern',
        minWidth: 130,
        title: $t('workflows.colDomain'),
      },
      {
        field: 'version',
        minWidth: 220,
        slots: { default: 'version' },
        title: $t('workflows.colVersion'),
      },
      {
        align: 'right',
        fixed: 'right',
        headerAlign: 'right',
        resizable: false,
        slots: { default: 'actions' },
        title: $t('workflows.colActions'),
        width: 90,
      },
    ],
    data: ctx.data,
    loading: ctx.loading,
    rowConfig: { isHover: true, keyField: 'id' },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
  };
}

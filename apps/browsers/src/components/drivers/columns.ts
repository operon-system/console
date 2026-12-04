import type {
  TableFilterField,
  TableRowActionGroup,
  VxeColumnToggleConfig,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { DriverReleaseItem } from '../../api/browsers';
import type { DriverProgressState } from '../../stores/browser-drivers';
import type { DriverRowCallbacks } from './drivers-table-row-actions.vue';

import { VXE_DENSITY_SIZE_MAP } from '@operon/common-ui';

import {
  Check,
  CheckCircle2,
  CircleDot,
  Cpu,
  Download,
  Trash2,
} from '@lucide/vue';

import { $t } from '../../locales';

export type { DriverRowCallbacks };

export function isActiveProgressStage(stage?: string): boolean {
  return stage === 'downloading' || stage === 'extracting';
}

export function formatProgressLabel(progress: DriverProgressState): string {
  const stageText =
    progress.stage === 'extracting'
      ? $t('browsers.driver_stage_extracting')
      : $t('browsers.driver_stage_downloading');

  if (
    typeof progress.totalBytes === 'number' &&
    progress.totalBytes > 0 &&
    typeof progress.downloadedBytes === 'number'
  ) {
    const dlMb = (progress.downloadedBytes / 1_048_576).toFixed(1);
    const totalMb = (progress.totalBytes / 1_048_576).toFixed(1);
    return `${stageText} (${dlMb} / ${totalMb} MB · ${progress.percent}%)`;
  }
  return `${stageText} (${progress.percent}%)`;
}

export function releaseStatusVariant(
  status: string,
): 'default' | 'destructive' | 'outline' | 'secondary' {
  const lower = status.toLowerCase();
  if (lower === 'buggy' || lower === 'deprecated') return 'destructive';
  if (lower === 'recommended' || lower === 'stable') return 'secondary';
  return 'outline';
}

export function createDriverToggleColumns(): VxeColumnToggleConfig[] {
  return [
    { field: 'version', title: $t('browsers.drivers_col_version') },
    { field: 'channel', title: $t('browsers.drivers_col_channel') },
    { field: 'status', title: $t('browsers.drivers_col_status') },
    { field: 'installed', title: $t('browsers.drivers_col_state') },
    { field: 'sizeMb', title: $t('browsers.drivers_col_size') },
    { field: 'notes', title: $t('browsers.drivers_col_notes') },
  ];
}

export function createDriverFilterFields(
  drivers: readonly DriverReleaseItem[],
): TableFilterField[] {
  const channelOptions = [...new Set(drivers.map((d) => d.channel))]
    .toSorted()
    .map((ch) => ({
      icon: Cpu,
      label: ch.toUpperCase(),
      value: ch,
    }));

  const statusOptions = [...new Set(drivers.map((d) => d.status))]
    .toSorted()
    .map((st) => ({
      label: st,
      value: st,
    }));

  const fields: TableFilterField[] = [
    {
      columnId: 'installed',
      icon: CheckCircle2,
      options: [
        {
          icon: CheckCircle2,
          label: $t('browsers.drivers_state_installed'),
          value: 'installed',
        },
        {
          icon: Download,
          label: $t('browsers.drivers_state_available'),
          value: 'available',
        },
      ],
      title: $t('browsers.drivers_col_state'),
    },
  ];

  if (channelOptions.length > 0) {
    fields.push({
      columnId: 'channel',
      icon: Cpu,
      options: channelOptions,
      title: $t('browsers.drivers_col_channel'),
    });
  }

  if (statusOptions.length > 0) {
    fields.push({
      columnId: 'status',
      icon: CircleDot,
      options: statusOptions,
      title: $t('browsers.drivers_col_status'),
    });
  }

  return fields;
}

export function createDriverRowActionGroups(
  driver: DriverReleaseItem,
  actions: DriverRowCallbacks,
  state: {
    busy: boolean;
    hasRunningSessions: boolean;
    installing: boolean;
  },
): TableRowActionGroup[] {
  if (!driver.installed) {
    return [
      {
        id: 'primary',
        items: [
          {
            disabled: state.installing || state.busy,
            icon: Download,
            id: 'install',
            label: $t('browsers.driver_install_btn'),
            onSelect: () => actions.onInstall(driver.version),
          },
        ],
      },
    ];
  }

  return [
    {
      id: 'primary',
      items: [
        {
          disabled: driver.isActive || state.busy,
          icon: Check,
          id: 'select',
          label: $t('browsers.driver_select_btn'),
          onSelect: () => actions.onSelect(driver.version),
        },
      ],
    },
    {
      id: 'danger',
      items: [
        {
          destructive: true,
          disabled: driver.isActive || state.hasRunningSessions || state.busy,
          icon: Trash2,
          id: 'uninstall',
          label: $t('browsers.driver_uninstall_btn'),
          onSelect: () => actions.onUninstall(driver.version),
        },
      ],
    },
  ];
}

export function createDriversGridOptions(ctx: {
  data: DriverReleaseItem[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<DriverReleaseItem> {
  return {
    columns: [
      {
        field: 'version',
        minWidth: 160,
        slots: { default: 'version' },
        sortable: true,
        title: $t('browsers.drivers_col_version'),
      },
      {
        field: 'channel',
        minWidth: 100,
        slots: { default: 'channel' },
        sortable: true,
        title: $t('browsers.drivers_col_channel'),
      },
      {
        field: 'status',
        minWidth: 120,
        slots: { default: 'status' },
        sortable: true,
        title: $t('browsers.drivers_col_status'),
      },
      {
        field: 'installed',
        slots: { default: 'installed' },
        sortable: true,
        title: $t('browsers.drivers_col_state'),
        width: 130,
      },
      {
        field: 'sizeMb',
        slots: { default: 'sizeMb' },
        sortable: true,
        title: $t('browsers.drivers_col_size'),
        width: 110,
      },
      {
        field: 'notes',
        minWidth: 200,
        slots: { default: 'notes' },
        title: $t('browsers.drivers_col_notes'),
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('common.actions'),
        width: 68,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'cursor-pointer',
    rowConfig: {
      isHover: true,
      keyField: 'version',
    },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: {
      remote: true,
    },
  };
}

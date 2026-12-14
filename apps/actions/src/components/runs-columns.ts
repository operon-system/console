import type {
  FooterMetricItem,
  TableFilterField,
  TableRowActionGroup,
  VxeGridProps,
  VxeTableDensity,
} from '@operon/common-ui';

import type { WorkflowSchema } from '../api/ci-logs';
import type { WorkflowRunRecord } from '../utils/ci-log-parser';

import {
  createClientVxeFetcher,
  VXE_DENSITY_SIZE_MAP,
} from '@operon/common-ui';

import {
  AlertCircle,
  ChevronRight,
  Play,
  RotateCcw,
  Square,
  Trash2,
} from '@lucide/vue';

import { $t } from '../locales';

export function createRunsToggleColumns() {
  return [
    { field: 'runNumber', title: '#' },
    { field: 'title', title: $t('actions.col_run') },
    { field: 'gitRef', title: $t('actions.col_ref') },
    { field: 'durationSeconds', title: $t('actions.col_duration') },
    { field: 'startedAt', title: $t('actions.col_when') },
  ];
}

export function createRunsFilterFields(
  workflows: readonly WorkflowSchema[],
  records: readonly WorkflowRunRecord[],
): TableFilterField[] {
  const seen = new Map<string, string>();
  for (const wf of workflows) {
    seen.set(wf.id, wf.name);
  }
  for (const record of records) {
    const key = record.workflowId || record.target;
    if (key && !seen.has(key)) {
      seen.set(key, key);
    }
  }
  const workflowOptions = [...seen.entries()].map(([value, label]) => ({
    label,
    value,
  }));

  const fields: TableFilterField[] = [
    {
      columnId: 'status',
      options: [
        { label: $t('actions.status_running'), value: 'running' },
        { label: $t('actions.status_passed'), value: 'pass' },
        { label: $t('actions.status_failed'), value: 'fail' },
        { label: $t('actions.status_stopped'), value: 'stopped' },
      ],
      title: $t('common.status'),
    },
  ];

  if (workflowOptions.length > 0) {
    fields.push({
      columnId: 'workflow',
      options: workflowOptions,
      title: $t('actions.col_run'),
    });
  }

  return fields;
}

export function createRunsFetcher(getSource: () => WorkflowRunRecord[]) {
  return createClientVxeFetcher<WorkflowRunRecord>({
    facetExtractors: {
      status: (record) => record.status,
      workflow: (record) => record.workflowId || record.target,
    },
    getSource,
    matchesKeyword: (record, q) => {
      const num = `#${record.runNumber}`;
      return (
        num.includes(q) ||
        record.title.toLowerCase().includes(q) ||
        record.target.toLowerCase().includes(q) ||
        record.gitRef.toLowerCase().includes(q)
      );
    },
    sortExtractors: {
      durationSeconds: (record) => record.durationSeconds ?? 0,
      runNumber: (record) => record.runNumber,
      startedAt: (record) => record.startedAt || '',
    },
  });
}

export function buildRunsGridOptions(ctx: {
  data: WorkflowRunRecord[];
  density: VxeTableDensity;
  loading: boolean;
}): VxeGridProps<WorkflowRunRecord> {
  return {
    checkboxConfig: {
      checkMethod: ({ row }) => row.status !== 'running',
      highlight: true,
    },
    columns: [
      { type: 'checkbox', width: 42 },
      {
        field: 'runNumber',
        slots: { default: 'runNumber' },
        sortable: true,
        title: '#',
        width: 78,
      },
      {
        field: 'title',
        minWidth: 240,
        slots: { default: 'runInfo' },
        title: $t('actions.col_run'),
      },
      {
        field: 'gitRef',
        minWidth: 120,
        slots: { default: 'gitRef' },
        title: $t('actions.col_ref'),
      },
      {
        field: 'durationSeconds',
        slots: { default: 'duration' },
        sortable: true,
        title: $t('actions.col_duration'),
        width: 96,
      },
      {
        field: 'startedAt',
        slots: { default: 'startedAt' },
        sortable: true,
        title: $t('actions.col_when'),
        width: 112,
      },
      {
        align: 'right',
        field: 'actions',
        headerAlign: 'right',
        slots: { default: 'actions' },
        title: $t('actions.col_actions'),
        width: 112,
      },
    ],
    data: ctx.data,
    height: '100%',
    loading: ctx.loading,
    rowClassName: 'cursor-pointer',
    rowConfig: { isHover: true, keyField: 'runId' },
    size: VXE_DENSITY_SIZE_MAP[ctx.density],
    sortConfig: { remote: true },
  };
}

export interface RunRowActionHandlers {
  canStopActiveRun: boolean;
  deletingRunId: null | string;
  onDelete: (record: WorkflowRunRecord) => void;
  onOpen: (runId: string) => void;
  onRerun: (record: WorkflowRunRecord) => void;
  onStop: (runId: string) => void;
  runnerAvailable: boolean;
  runnerBusy: boolean;
}

export function buildRunRowActions(
  record: WorkflowRunRecord,
  handlers: RunRowActionHandlers,
): TableRowActionGroup[] {
  const primaryItems: TableRowActionGroup['items'] = [
    {
      icon: ChevronRight,
      id: 'inspect',
      label: $t('actions.open_run_btn'),
      onSelect: () => handlers.onOpen(record.runId),
    },
  ];
  if (record.status === 'running' && handlers.canStopActiveRun) {
    primaryItems.push({
      destructive: true,
      icon: Square,
      id: 'stop',
      label: $t('actions.stop_btn'),
      onSelect: () => handlers.onStop(record.runId),
    });
  } else if (handlers.runnerAvailable) {
    primaryItems.push({
      disabled: handlers.runnerBusy,
      icon: RotateCcw,
      id: 'rerun',
      label: $t('actions.rerun_btn'),
      onSelect: () => handlers.onRerun(record),
    });
  }
  const groups: TableRowActionGroup[] = [
    { id: 'primary', items: primaryItems },
  ];
  if (record.status !== 'running') {
    groups.push({
      id: 'danger',
      items: [
        {
          destructive: true,
          disabled: handlers.deletingRunId === record.runId,
          icon: Trash2,
          id: 'delete',
          label: $t('actions.delete_run_btn'),
          onSelect: () => handlers.onDelete(record),
        },
      ],
    });
  }
  return groups;
}

export function buildRunFooterMetrics(
  records: readonly WorkflowRunRecord[],
): FooterMetricItem[] {
  const total = records.length;
  let running = 0;
  let pass = 0;
  let fail = 0;
  for (const r of records) {
    if (r.status === 'running') running += 1;
    else if (r.status === 'pass') pass += 1;
    else if (r.status === 'fail') fail += 1;
  }
  return [
    {
      icon: Play,
      iconClass: 'text-muted-foreground',
      key: 'all',
      label: $t('common.total'),
      value: total,
    },
    {
      columnId: 'status',
      filterValue: 'running',
      icon: Play,
      iconClass: 'text-primary',
      key: 'running',
      label: $t('actions.status_running'),
      value: running,
    },
    {
      columnId: 'status',
      filterValue: 'pass',
      icon: ChevronRight,
      iconClass: 'text-success',
      key: 'pass',
      label: $t('actions.status_passed'),
      value: pass,
    },
    {
      columnId: 'status',
      filterValue: 'fail',
      icon: AlertCircle,
      iconClass: 'text-destructive',
      key: 'fail',
      label: $t('actions.status_failed'),
      value: fail,
    },
  ];
}

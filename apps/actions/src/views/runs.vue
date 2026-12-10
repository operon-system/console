<script lang="ts" setup>
import type {
  FooterMetricItem,
  OperonVxeGridExpose,
  TableFilterField,
  TableRowActionGroup,
  VxeGridProps,
  VxeTableDefines,
  VxeTableDensity,
} from '@operon/common-ui';

import type { CiSuiteTarget, WorkflowSchema } from '../api/ci-logs';
import type { WorkflowRunRecord } from '../utils/ci-log-parser';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import {
  confirm,
  createClientVxeFetcher,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeFooterMetrics,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
  useAsyncAction,
  useOperonVxeTable,
  VXE_DENSITY_SIZE_MAP,
} from '@operon/common-ui';
import { useDaemonHeartbeat } from '@operon/kernel';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from '@operon-core/shadcn-ui';

import {
  AlertCircle,
  ChevronRight,
  FileCode2,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
} from '@lucide/vue';

import RunStatusIcon from '../components/RunStatusIcon.vue';
import WorkflowSchemaDialog from '../components/WorkflowSchemaDialog.vue';
import { $t } from '../locales';
import { useCiLogsStore } from '../stores/ci-logs';
import {
  displayRecordDuration,
  formatRunTimestamp,
  SUITE_TARGETS,
} from '../utils/ci-formatters';

defineOptions({ name: 'ActionsRunsView' });

const router = useRouter();
const daemon = useDaemonHeartbeat({ autoStart: false });
const store = useCiLogsStore();
store.retainStream();
const { execute: executeAction } = useAsyncAction();

const nowMs = ref(Date.now());
const selectedTarget = ref('all');
const schemaOpen = ref(false);
const deletingRunId = ref<null | string>(null);
const bulkDeleting = ref(false);
const clearingAll = ref(false);
const gridRef = ref<null | OperonVxeGridExpose<WorkflowRunRecord>>(null);
let ticker: null | ReturnType<typeof setInterval> = null;

function handleRunCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<WorkflowRunRecord>,
) {
  if (isInteractiveVxeCellTarget(params)) {
    return;
  }
  openRun(params.row.runId);
}

watch(
  () => daemon.isHealthy.value,
  (healthy, wasHealthy) => {
    if (healthy && wasHealthy === false) {
      void store.fetchLogs(true, false);
    }
  },
);

const runTargetOptions = computed(() => {
  if (store.verificationWorkflows.length > 0) {
    return [
      { label: $t('actions.all_workflows'), value: 'all' },
      ...store.verificationWorkflows.map((wf) => ({
        label: wf.name,
        value: `wf:${wf.id}`,
      })),
    ];
  }
  return SUITE_TARGETS.map((item) => ({
    label: $t(item.key),
    value: item.value === 'all' ? 'all' : `suite:${item.value}`,
  }));
});

watch(runTargetOptions, (options) => {
  if (!options.some((opt) => opt.value === selectedTarget.value)) {
    selectedTarget.value = 'all';
  }
});

const selectedWorkflow = computed<null | WorkflowSchema>(() => {
  if (!selectedTarget.value.startsWith('wf:')) return null;
  const wfId = selectedTarget.value.slice(3);
  return store.verificationWorkflows.find((wf) => wf.id === wfId) ?? null;
});

const selectedWorkflowRunnable = computed(() => {
  if (!selectedWorkflow.value) return true;
  return selectedWorkflow.value.jobs.some((job) =>
    Boolean(job.localSuite || job.steps.some((step) => step.localRunnable)),
  );
});

const canRunSelected = computed(
  () =>
    daemon.isHealthy.value &&
    store.runnerAvailable &&
    !store.isRunning &&
    !store.startingRun &&
    selectedWorkflowRunnable.value,
);

const runDisabledReason = computed(() => {
  if (!daemon.isHealthy.value) return $t('actions.daemon_unreachable');
  if (!store.runnerAvailable) return $t('actions.runner_unavailable');
  if (!selectedWorkflowRunnable.value) return $t('actions.ci_only_badge');
  if (store.isRunning || store.startingRun) {
    return $t('actions.runner_busy_hint');
  }
  return undefined;
});

const toggleColumns = computed(() => [
  { field: 'runNumber', title: '#' },
  { field: 'title', title: $t('actions.col_run') },
  { field: 'gitRef', title: $t('actions.col_ref') },
  { field: 'durationSeconds', title: $t('actions.col_duration') },
  { field: 'startedAt', title: $t('actions.col_when') },
]);

const workflowFilterOptions = computed(() => {
  const seen = new Map<string, string>();
  for (const wf of store.verificationWorkflows) {
    seen.set(wf.id, wf.name);
  }
  for (const record of store.runRecords) {
    const key = record.workflowId || record.target;
    if (key && !seen.has(key)) {
      seen.set(key, key);
    }
  }
  return [...seen.entries()].map(([value, label]) => ({ label, value }));
});

const filterFields = computed<TableFilterField[]>(() => {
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
  if (workflowFilterOptions.value.length > 0) {
    fields.push({
      columnId: 'workflow',
      options: workflowFilterOptions.value,
      title: $t('actions.col_run'),
    });
  }
  return fields;
});

const fetchPage = createClientVxeFetcher<WorkflowRunRecord>({
  facetExtractors: {
    status: (record) => record.status,
    workflow: (record) => record.workflowId || record.target,
  },
  getSource: () => store.runRecords,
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

function buildRunsGridOptions(ctx: {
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

function buildRunRowActions(record: WorkflowRunRecord): TableRowActionGroup[] {
  const primaryItems: TableRowActionGroup['items'] = [
    {
      icon: ChevronRight,
      id: 'inspect',
      label: $t('actions.open_run_btn'),
      onSelect: () => openRun(record.runId),
    },
  ];
  if (record.status === 'running' && store.canStopActiveRun) {
    primaryItems.push({
      destructive: true,
      icon: Square,
      id: 'stop',
      label: $t('actions.stop_btn'),
      onSelect: () => void handleStopRun(record.runId),
    });
  } else if (store.runnerAvailable) {
    primaryItems.push({
      disabled: store.isRunning || store.startingRun,
      icon: RotateCcw,
      id: 'rerun',
      label: $t('actions.rerun_btn'),
      onSelect: () => handleRerunRecord(record),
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
          disabled: deletingRunId.value === record.runId,
          icon: Trash2,
          id: 'delete',
          label: $t('actions.delete_run_btn'),
          onSelect: () => void requestDeleteRecord(record),
        },
      ],
    });
  }
  return groups;
}

const {
  applyFacetPreset,
  bulkActions,
  clearAllFilters,
  clearFilterField,
  clearSelection,
  contextMenuEnabled,
  currentPage,
  density,
  facetCounts,
  gridOptions,
  hasCustomColumnOrder,
  infiniteScroll,
  isFiltered,
  loadedCount,
  loadingMore,
  maximized,
  onCheckboxChange,
  onScrollBoundary,
  onSortChange,
  pageSize,
  reorderColumns,
  resetColumns,
  searchQuery,
  selectedFilters,
  selectedRows,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  silentRefresh,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<WorkflowRunRecord>({
  bulkActions: (): TableRowActionGroup[] => [
    {
      id: 'runs-danger',
      items: [
        {
          destructive: true,
          disabled: bulkDeleting.value || deletableSelectedRuns.value.length === 0,
          icon: Trash2,
          id: 'delete',
          label: $t('actions.bulk_delete_btn'),
          onSelect: () => void requestBulkDelete(),
        },
      ],
    },
  ],
  columns: toggleColumns,
  createGridOptions: buildRunsGridOptions,
  defaultPageSize: 10,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) => buildRunRowActions(row),
  rowKey: 'runId',
  storageKey: 'operon:actions:runs:table:vxe',
});

watch(
  () => store.runRecords,
  () => {
    void silentRefresh();
  },
);

const runFooterMetrics = computed<FooterMetricItem[]>(() => {
  const total = store.runRecords.length;
  let running = 0;
  let pass = 0;
  let fail = 0;
  for (const r of store.runRecords) {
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
});

function openRun(runId: string) {
  void router?.push({ name: 'ActionsRunDetail', params: { runId } });
}

async function triggerAndNotify(
  payload: { jobId?: string; suite?: CiSuiteTarget; workflowId?: string },
  label: string,
) {
  const result = await executeAction(() => store.runWorkflow(payload), {
    errorFallback: $t('actions.run_failed'),
    notifyLink: (runId) =>
      runId ? `/actions/runs/${encodeURIComponent(runId)}` : '/actions/runs',
    success: $t('actions.run_started', { suite: label }),
    tracking: { action: 'runWorkflow', view: 'ActionsRuns' },
  });
  if (!result.ok) return;
  if (isFiltered.value && totalRows.value === 0) {
    clearAllFilters();
  }
  schemaOpen.value = false;
}

function handleRunSelected() {
  if (!canRunSelected.value) return;
  if (selectedWorkflow.value) {
    void triggerAndNotify(
      { workflowId: selectedWorkflow.value.id },
      selectedWorkflow.value.name,
    );
    return;
  }
  if (selectedTarget.value.startsWith('suite:')) {
    const suite = selectedTarget.value.slice(6) as CiSuiteTarget;
    void triggerAndNotify({ suite }, suite);
    return;
  }
  void triggerAndNotify({ suite: 'all' }, $t('actions.all_workflows'));
}

function handleRerunRecord(record: WorkflowRunRecord) {
  if (record.workflowId) {
    void triggerAndNotify(
      { jobId: record.jobId ?? undefined, workflowId: record.workflowId },
      record.title,
    );
    return;
  }
  void triggerAndNotify(
    { suite: (record.target || 'all') as CiSuiteTarget },
    record.target,
  );
}

async function handleStopRun(runId?: string) {
  await executeAction(
    async () => {
      const stopped = await store.stopActiveRun(runId);
      if (!stopped) {
        throw new Error($t('actions.run_failed'));
      }
    },
    {
      errorFallback: $t('actions.run_failed'),
      success: $t('actions.stopped_ok'),
      tracking: { action: 'stopActiveRun', view: 'ActionsRuns' },
    },
  );
}

async function requestDeleteRecord(record: WorkflowRunRecord) {
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      deletingRunId.value = record.runId;
      try {
        const res = await executeAction(() => store.deleteRun(record.runId), {
          errorFallback: $t('actions.delete_failed'),
          success: $t('actions.deleted_run_ok', { num: record.runNumber }),
          tracking: { action: 'deleteRun', view: 'ActionsRuns' },
        });
        return res.ok;
      } finally {
        deletingRunId.value = null;
      }
    },
    cancelText: $t('actions.cancel_btn'),
    confirmText: $t('actions.delete_run_btn'),
    content: $t('actions.delete_run_desc', { num: record.runNumber }),
    icon: 'warning',
    title: $t('actions.delete_run_title'),
  }).catch(() => {});
}

const deletableSelectedRuns = computed<WorkflowRunRecord[]>(() =>
  selectedRows.value.filter(
    (record: WorkflowRunRecord) => record.status !== 'running',
  ),
);

async function requestBulkDelete() {
  const targets = deletableSelectedRuns.value;
  if (targets.length === 0) return;

  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      bulkDeleting.value = true;
      try {
        const res = await executeAction(
          () =>
            store.deleteRuns(
              targets.map((record: WorkflowRunRecord) => record.runId),
            ),
          {
            errorFallback: $t('actions.delete_failed'),
            success: $t('actions.deleted_runs_ok', { count: targets.length }),
            tracking: { action: 'bulkDeleteRuns', view: 'ActionsRuns' },
          },
        );
        if (res.ok) {
          await clearSelection();
        }
        return res.ok;
      } finally {
        bulkDeleting.value = false;
      }
    },
    cancelText: $t('actions.cancel_btn'),
    confirmText: $t('actions.bulk_delete_btn'),
    content: $t('actions.bulk_delete_desc', { count: targets.length }),
    icon: 'warning',
    title: $t('actions.bulk_delete_title'),
  }).catch(() => {});
}

async function requestClearAllLogs() {
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      clearingAll.value = true;
      try {
        const res = await executeAction(() => store.clearAllRuns(), {
          errorFallback: $t('actions.delete_failed'),
          success: $t('actions.cleared_all_ok'),
          tracking: { action: 'clearAllRuns', view: 'ActionsRuns' },
        });
        return res.ok;
      } finally {
        clearingAll.value = false;
      }
    },
    cancelText: $t('actions.cancel_btn'),
    confirmText: $t('actions.clear_all_confirm'),
    content: $t('actions.clear_all_desc'),
    icon: 'warning',
    title: $t('actions.clear_all_title'),
  }).catch(() => {});
}

onMounted(() => {
  ticker = setInterval(() => {
    if (
      store.isRunning ||
      store.runRecords.some((r) => r.status === 'running')
    ) {
      nowMs.value = Date.now();
    }
  }, 1000);
  void store.fetchLogs(false, false);
});

onBeforeUnmount(() => {
  if (ticker) {
    clearInterval(ticker);
    ticker = null;
  }
  store.releaseStream();
});
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5">
    <template #header-right>
      <Select v-model="selectedTarget">
        <SelectTrigger
          size="sm"
          class="h-8 w-[190px]"
          :disabled="store.isRunning || store.startingRun"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem
              v-for="item in runTargetOptions"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>

      <Button
        v-if="selectedWorkflow"
        size="sm"
        variant="outline"
        @click="schemaOpen = true"
      >
        <FileCode2 data-icon="inline-start" />
        <span>{{ $t('actions.workflow_schema_btn') }}</span>
      </Button>

      <Button
        v-if="store.canStopActiveRun"
        size="sm"
        variant="destructive"
        @click="handleStopRun()"
      >
        <Square data-icon="inline-start" />
        <span>{{ $t('actions.stop_btn') }}</span>
      </Button>
      <Button
        v-else
        size="sm"
        :disabled="!canRunSelected"
        :title="runDisabledReason"
        @click="handleRunSelected()"
      >
        <Play data-icon="inline-start" />
        <span>{{ $t('actions.run_btn') }}</span>
      </Button>

      <Button
        size="sm"
        variant="outline"
        :disabled="
          store.runRecords.length === 0 || store.isRunning || clearingAll
        "
        @click="requestClearAllLogs()"
      >
        <Trash2 data-icon="inline-start" />
        <span>{{ $t('actions.clear_all_btn') }}</span>
      </Button>

      <Button
        size="icon-sm"
        variant="outline"
        :aria-label="$t('actions.refresh_btn')"
        :title="$t('actions.refresh_btn')"
        :disabled="store.loading"
        @click="store.fetchLogs(false, false)"
      >
        <RefreshCw :class="[store.loading && 'animate-spin']" />
      </Button>
    </template>

    <Alert v-if="store.error" variant="destructive">
      <AlertCircle />
      <AlertTitle>{{ $t('actions.error_title') }}</AlertTitle>
      <AlertDescription>{{ store.error }}</AlertDescription>
    </Alert>

    <div
      v-if="store.loading && store.runRecords.length === 0"
      class="flex flex-col gap-3"
    >
      <Skeleton class="h-10 w-full rounded-lg" />
      <Skeleton class="h-72 w-full rounded-xl" />
    </div>

    <OperonVxeGrid
      v-else
      ref="gridRef"
      class="min-h-0 flex-1"
      :maximized="maximized"
      :options="gridOptions"
      @cell-dblclick="handleRunCellDblclick"
      @checkbox-change="onCheckboxChange"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #toolbar>
        <OperonVxeToolbar
          :bulk-actions="bulkActions"
          :bulk-label="$t('common.actions')"
          :columns="toolbarColumns"
          :columns-customized="hasCustomColumnOrder"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :infinite-scroll="infiniteScroll"
          :loading="store.loading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-refresh="() => store.fetchLogs(false, false)"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('actions.search_runs_placeholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('actions.selected_count', { count: selectedRows.length })
          "
          @clear-all-filters="clearAllFilters"
          @clear-filter-field="clearFilterField"
          @reorder-columns="reorderColumns"
          @reset-columns="resetColumns"
          @toggle-column="toggleColumn"
          @toggle-column-fixed="toggleColumnFixed"
          @toggle-filter="toggleFilter"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        />
      </template>

      <template #runNumber="{ row: record }">
        <button
          type="button"
          class="flex cursor-pointer items-center gap-2 font-mono text-xs tabular-nums hover:underline"
          @click.stop="openRun(record.runId)"
        >
          <RunStatusIcon :status="record.status" />
          <span class="font-medium">#{{ record.runNumber }}</span>
        </button>
      </template>

      <template #runInfo="{ row: record }">
        <div class="flex flex-col gap-0.5 py-0.5">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="cursor-pointer text-left font-medium hover:underline"
              @click.stop="openRun(record.runId)"
            >
              {{ record.title }}
            </button>
            <Badge
              v-if="record.errorCount > 0"
              variant="destructive"
              class="tabular-nums"
            >
              {{ $t('actions.step_err', { count: record.errorCount }) }}
            </Badge>
            <Badge
              v-if="record.warnCount > 0"
              variant="secondary"
              class="tabular-nums"
            >
              {{ $t('actions.step_warn', { count: record.warnCount }) }}
            </Badge>
          </div>
          <span class="text-muted-foreground font-mono text-xs">
            {{ record.target }} ·
            {{
              $t('actions.jobs_count', {
                count: record.jobsCount ?? record.jobs.length,
              })
            }}
          </span>
        </div>
      </template>

      <template #gitRef="{ row: record }">
        <Badge v-if="record.gitRef" variant="secondary" class="font-mono">
          {{ record.gitRef }}
        </Badge>
      </template>

      <template #duration="{ row: record }">
        <span class="text-muted-foreground text-xs tabular-nums">
          {{ displayRecordDuration(record, nowMs) }}
        </span>
      </template>

      <template #startedAt="{ row: record }">
        <span class="text-muted-foreground text-xs tabular-nums">
          {{ formatRunTimestamp(record.startedAt) || '—' }}
        </span>
      </template>

      <template #actions="{ row: record }">
        <div class="flex items-center justify-end gap-1" @click.stop>
          <Button
            v-if="record.status === 'running' && store.canStopActiveRun"
            size="icon-xs"
            variant="ghost"
            :aria-label="$t('actions.stop_btn')"
            @click="handleStopRun(record.runId)"
          >
            <Square class="text-destructive" />
          </Button>
          <Button
            v-else-if="store.runnerAvailable"
            size="icon-xs"
            variant="ghost"
            :aria-label="$t('actions.rerun_btn')"
            :disabled="store.isRunning || store.startingRun"
            @click="handleRerunRecord(record)"
          >
            <RotateCcw />
          </Button>
          <Button
            v-if="record.status !== 'running'"
            size="icon-xs"
            variant="ghost"
            class="text-muted-foreground hover:text-destructive"
            :aria-label="$t('actions.delete_run_btn')"
            :disabled="deletingRunId === record.runId"
            @click="requestDeleteRecord(record)"
          >
            <Trash2 />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            :aria-label="$t('actions.open_run_btn')"
            @click="openRun(record.runId)"
          >
            <ChevronRight />
          </Button>
        </div>
      </template>

      <template #empty>
        <EmptyState
          class="min-h-[200px]"
          :description="$t('actions.empty_desc')"
          :title="$t('actions.empty_title')"
        />
      </template>

      <template #footer>
        <OperonVxeFooterMetrics
          :items="runFooterMetrics"
          :loaded="loadedCount"
          :loading="loadingMore"
          :selected-filters="selectedFilters"
          :total="totalRows"
          @apply-preset="applyFacetPreset"
        />
      </template>

      <template #pagination>
        <OperonVxePagination
          v-if="!infiniteScroll"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>

    <WorkflowSchemaDialog
      v-model:open="schemaOpen"
      :workflow="selectedWorkflow"
      :can-run="daemon.isHealthy.value && store.runnerAvailable"
      :disabled="store.isRunning || store.startingRun"
      @run-job="
        ({ jobId, workflowId }) =>
          triggerAndNotify({ jobId, workflowId }, `${workflowId}:${jobId}`)
      "
    />
  </Page>
</template>

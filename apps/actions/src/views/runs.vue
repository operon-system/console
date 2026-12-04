<script lang="ts" setup>
import type {
  OperonVxeGridExpose,
  TableFilterField,
  TableRowActionGroup,
  VxeGridProps,
  VxeTableDefines,
  VxeTableDensity,
} from '@operon/common-ui';

import type { CiSuiteTarget, WorkflowSchema } from '../api/ci-logs';
import type { CiRunStatus, WorkflowRunRecord } from '../utils/ci-log-parser';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import {
  confirm,
  createClientVxeFetcher,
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
  Badge,
  Button,
  Card,
  CardContent,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Queue,
  QueueItem,
  QueueItemContent,
  QueueItemDescription,
  QueueList,
  QueueSection,
  QueueSectionContent,
  QueueSectionLabel,
  QueueSectionTrigger,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
} from '@operon-core/shadcn-ui';

import {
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
const selectedJobId = ref('__all__');
const schemaOpen = ref(false);
const deletingRunId = ref<null | string>(null);
const clearingAll = ref(false);
const gridRef = ref<null | OperonVxeGridExpose<WorkflowRunRecord>>(null);
let ticker: null | ReturnType<typeof setInterval> = null;

function handleRunCellClick(
  params: VxeTableDefines.CellClickEventParams<WorkflowRunRecord>,
) {
  if (params.column?.field === 'actions') return;
  openRun(params.row.runId);
}

watch(
  () => store.selectedWorkflowFilter,
  () => {
    selectedJobId.value = '__all__';
  },
);

watch(
  () => daemon.isHealthy.value,
  (healthy, wasHealthy) => {
    if (healthy && wasHealthy === false) {
      void store.fetchLogs(true, false);
    }
  },
);

function runnableJobsFor(wf: WorkflowSchema) {
  return wf.jobs.filter((job) =>
    Boolean(job.localSuite || job.steps.some((step) => step.localRunnable)),
  );
}

function latestStatusForWorkflow(workflowId: string): CiRunStatus {
  const match = store.runRecords.find(
    (record) =>
      record.workflowId === workflowId || record.target === workflowId,
  );
  return match?.status ?? 'empty';
}

const runnableSelectedJobs = computed(() =>
  store.selectedWorkflow ? runnableJobsFor(store.selectedWorkflow) : [],
);

const toggleColumns = computed(() => [
  { field: 'runNumber', title: '#' },
  { field: 'title', title: $t('actions.col_run') },
  { field: 'gitRef', title: $t('actions.col_ref') },
  { field: 'durationSeconds', title: $t('actions.col_duration') },
  { field: 'startedAt', title: $t('actions.col_when') },
]);

const filterFields = computed<TableFilterField[]>(() => [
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
]);

const fetchPage = createClientVxeFetcher<WorkflowRunRecord>({
  facetExtractors: {
    status: (record) => record.status,
  },
  getSource: () => store.filteredRunRecords,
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
    columns: [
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
  clearAllFilters,
  clearFilterField,
  contextMenuEnabled,
  currentPage,
  density,
  facetCounts,
  gridOptions,
  infiniteScroll,
  isFiltered,
  maximized,
  onMenuClick,
  onScrollBoundary,
  onSortChange,
  pageSize,
  resetColumns,
  searchQuery,
  selectedFilters,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  silentRefresh,
  toggleColumn,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<WorkflowRunRecord>({
  columns: toggleColumns,
  createGridOptions: buildRunsGridOptions,
  defaultInfiniteScroll: false,
  defaultPageSize: 10,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) => buildRunRowActions(row),
  rowKey: 'runId',
  storageKey: 'operon:actions:runs:table:vxe',
});

watch(
  () => store.filteredRunRecords,
  () => {
    void silentRefresh();
  },
);

function openRun(runId: string) {
  void router?.push({ name: 'ActionsRunDetail', params: { runId } });
}

async function triggerAndNotify(
  payload: { jobId?: string; suite?: CiSuiteTarget; workflowId?: string },
  label: string,
) {
  const result = await executeAction(() => store.runWorkflow(payload), {
    errorFallback: $t('actions.run_failed'),
    success: $t('actions.run_started', { suite: label }),
    tracking: { action: 'runWorkflow', view: 'ActionsRuns' },
  });
  if (!result.ok) return;
  if (isFiltered.value && totalRows.value === 0) {
    clearAllFilters();
  }
  schemaOpen.value = false;
}

function handleBannerRun() {
  const wf = store.selectedWorkflow;
  if (wf && runnableSelectedJobs.value.length > 0) {
    const jobId =
      selectedJobId.value === '__all__' ? undefined : selectedJobId.value;
    void triggerAndNotify(
      { jobId, workflowId: wf.id },
      jobId ? `${wf.name} (${jobId})` : wf.name,
    );
    return;
  }
  const suite = store.targetSuite;
  void triggerAndNotify({ suite }, suite);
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
  <Page
    content-class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 lg:overflow-hidden lg:p-6"
  >
    <template #header-right>
      <Button
        v-if="store.runRecords.length > 0"
        size="sm"
        variant="outline"
        :disabled="store.isRunning || clearingAll"
        @click="requestClearAllLogs()"
      >
        <Trash2 data-icon="inline-start" />
        <span>{{ $t('actions.clear_all_btn') }}</span>
      </Button>
      <Button
        size="icon-sm"
        variant="outline"
        :aria-label="$t('actions.refresh_btn')"
        :disabled="store.loading"
        @click="store.fetchLogs(false, false)"
      >
        <RefreshCw :class="[store.loading && 'animate-spin']" />
      </Button>
    </template>

    <div
      v-if="
        store.loading &&
        store.workflows.length === 0 &&
        store.runRecords.length === 0
      "
      class="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]"
    >
      <Skeleton class="h-72 rounded-lg" />
      <div class="flex flex-col gap-3">
        <Skeleton class="h-24 rounded-lg" />
        <Skeleton class="h-64 rounded-lg" />
      </div>
    </div>

    <!-- GitHub Actions Split Layout -->
    <div
      v-else
      class="grid min-h-0 flex-1 items-start gap-4 lg:grid-cols-[260px_1px_minmax(0,1fr)] lg:items-stretch lg:overflow-hidden"
    >
      <!-- Left Workflows Sidebar -->
      <Queue class="max-h-full gap-1.5 overflow-y-auto p-2 shadow-none">
        <QueueList class="pr-0">
          <QueueItem
            class="w-full py-1.5"
            :class="[
              store.selectedWorkflowFilter === 'all'
                ? 'bg-accent text-accent-foreground hover:bg-accent'
                : '',
            ]"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
              @click="store.selectWorkflowFilter('all')"
            >
              <QueueItemContent class="truncate font-medium">
                {{ $t('actions.all_workflows') }}
              </QueueItemContent>
              <Badge variant="secondary" class="tabular-nums">
                {{ store.runRecords.length }}
              </Badge>
            </button>
          </QueueItem>
        </QueueList>

        <QueueSection
          v-if="store.verificationWorkflows.length > 0"
          default-open
        >
          <QueueSectionTrigger class="px-2.5 py-1.5">
            <QueueSectionLabel
              :count="store.verificationWorkflows.length"
              :label="$t('actions.workflows_verification')"
            />
          </QueueSectionTrigger>
          <QueueSectionContent>
            <QueueList class="mt-1 pr-0">
              <QueueItem
                v-for="wf in store.verificationWorkflows"
                :key="wf.id"
                class="w-full py-1.5"
                :class="[
                  store.selectedWorkflowFilter === wf.id
                    ? 'bg-accent text-accent-foreground hover:bg-accent'
                    : '',
                ]"
              >
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                  @click="store.selectWorkflowFilter(wf.id)"
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <RunStatusIcon :status="latestStatusForWorkflow(wf.id)" />
                    <div class="flex min-w-0 flex-col">
                      <QueueItemContent class="truncate font-medium">
                        {{ wf.name }}
                      </QueueItemContent>
                      <QueueItemDescription class="truncate font-mono text-xs">
                        {{ wf.file.replace('.github/workflows/', '') }}
                      </QueueItemDescription>
                    </div>
                  </div>
                </button>
              </QueueItem>
            </QueueList>
          </QueueSectionContent>
        </QueueSection>
      </Queue>

      <Separator orientation="vertical" class="hidden self-stretch lg:block" />

      <!-- Right Main Workflow Runs Area -->
      <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <!-- Workflow Banner Card -->
        <Card class="gap-0 py-0">
          <CardContent
            class="flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <div class="flex min-w-0 flex-col gap-1">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-base font-semibold">
                  {{
                    store.selectedWorkflow
                      ? store.selectedWorkflow.name
                      : $t('actions.all_workflows')
                  }}
                </h2>
                <Badge
                  v-if="store.selectedWorkflow"
                  variant="outline"
                  class="font-mono"
                >
                  {{ store.selectedWorkflow.file }}
                </Badge>
                <Badge
                  v-if="
                    store.selectedWorkflow && runnableSelectedJobs.length === 0
                  "
                  variant="secondary"
                >
                  {{ $t('actions.ci_only_badge') }}
                </Badge>
              </div>
              <div
                v-if="store.selectedWorkflow?.triggers.length"
                class="flex flex-wrap items-center gap-1.5"
              >
                <Badge
                  v-for="trigger in store.selectedWorkflow.triggers"
                  :key="trigger"
                  variant="secondary"
                >
                  {{ trigger }}
                </Badge>
              </div>
              <p v-else class="text-xs text-muted-foreground">
                {{ $t('actions.runs_count', { count: totalRows }) }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <Button
                v-if="store.selectedWorkflow"
                size="sm"
                variant="outline"
                @click="schemaOpen = true"
              >
                <FileCode2 data-icon="inline-start" />
                <span>{{ $t('actions.workflow_schema_btn') }}</span>
              </Button>

              <template v-if="store.runnerAvailable">
                <template
                  v-if="
                    store.selectedWorkflow && runnableSelectedJobs.length > 0
                  "
                >
                  <Select v-model="selectedJobId">
                    <SelectTrigger
                      size="sm"
                      class="w-[190px]"
                      :disabled="store.isRunning || store.startingRun"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="__all__">
                          {{ $t('actions.all_runnable_jobs') }}
                        </SelectItem>
                        <SelectItem
                          v-for="job in runnableSelectedJobs"
                          :key="job.id"
                          :value="job.id"
                        >
                          {{ job.name }}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </template>
                <template v-else-if="!store.selectedWorkflow">
                  <Select v-model="store.targetSuite">
                    <SelectTrigger
                      size="sm"
                      class="w-[155px]"
                      :disabled="store.isRunning || store.startingRun"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem
                          v-for="item in SUITE_TARGETS"
                          :key="item.value"
                          :value="item.value"
                        >
                          {{ $t(item.key) }}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </template>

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
                  v-else-if="
                    !store.selectedWorkflow || runnableSelectedJobs.length > 0
                  "
                  size="sm"
                  :disabled="store.isRunning || store.startingRun"
                  @click="handleBannerRun()"
                >
                  <Play data-icon="inline-start" />
                  <span>{{ $t('actions.run_btn') }}</span>
                </Button>
              </template>
            </div>
          </CardContent>
        </Card>

        <!-- Runs History Table -->
        <OperonVxeGrid
          ref="gridRef"
          class="min-h-[320px] flex-1"
          :maximized="maximized"
          :options="gridOptions"
          @cell-click="handleRunCellClick"
          @menu-click="onMenuClick"
          @scroll-boundary="onScrollBoundary"
          @sort-change="onSortChange"
        >
          <template #toolbar>
            <OperonVxeToolbar
              :columns="toolbarColumns"
              :context-menu-enabled="contextMenuEnabled"
              :density="density"
              :facet-counts="facetCounts"
              :filter-fields="filterFields"
              :infinite-scroll="infiniteScroll"
              :loading="store.loading"
              :maximized="maximized"
              :on-refresh="() => store.fetchLogs(false, false)"
              :on-toggle-context-menu="toggleContextMenu"
              :on-toggle-infinite-scroll="toggleInfiniteScroll"
              :on-toggle-maximize="toggleMaximize"
              :search-placeholder="$t('actions.search_runs_placeholder')"
              :search-value="searchQuery"
              :selected-filters="selectedFilters"
              @clear-all-filters="clearAllFilters"
              @clear-filter-field="clearFilterField"
              @reset-columns="resetColumns"
              @toggle-column="toggleColumn"
              @toggle-filter="toggleFilter"
              @update:density="setDensity"
              @update:search-value="setSearchQuery"
            />
          </template>
          <template #runNumber="{ row: record }">
            <div class="flex items-center gap-2 font-mono text-xs tabular-nums">
              <RunStatusIcon :status="record.status" />
              <span class="font-medium">#{{ record.runNumber }}</span>
            </div>
          </template>

          <template #runInfo="{ row: record }">
            <div class="flex flex-col gap-0.5 py-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ record.title }}</span>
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
            <Empty class="min-h-[200px]">
              <EmptyHeader>
                <EmptyTitle>{{ $t('actions.empty_title') }}</EmptyTitle>
                <EmptyDescription>
                  {{ $t('actions.empty_desc') }}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent v-if="store.runnerAvailable && !isFiltered">
                <Button
                  size="sm"
                  variant="outline"
                  :disabled="store.isRunning || store.startingRun"
                  @click="handleBannerRun()"
                >
                  <Play data-icon="inline-start" />
                  <span>{{ $t('actions.run_btn') }}</span>
                </Button>
              </EmptyContent>
              <EmptyContent v-else-if="isFiltered">
                <Button size="sm" variant="outline" @click="clearAllFilters">
                  {{ $t('common.reset') }}
                </Button>
              </EmptyContent>
            </Empty>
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
      </div>
    </div>

    <WorkflowSchemaDialog
      v-model:open="schemaOpen"
      :workflow="store.selectedWorkflow"
      :can-run="store.runnerAvailable"
      :disabled="store.isRunning || store.startingRun"
      @run-job="
        ({ jobId, workflowId }) =>
          triggerAndNotify({ jobId, workflowId }, `${workflowId}:${jobId}`)
      "
    />
  </Page>
</template>

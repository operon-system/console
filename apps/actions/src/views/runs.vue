<script lang="ts" setup>
import type { CiSuiteTarget, WorkflowSchema } from '../api/ci-logs';
import type { CiRunStatus, WorkflowRunRecord } from '../utils/ci-log-parser';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useDaemonHeartbeat, useKernel } from '@operon/kernel';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import {
  ChevronRight,
  CirclePlay,
  FileCode2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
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

type StatusFilter = 'all' | 'fail' | 'pass' | 'running' | 'stopped';

const router = useRouter();
const kernel = useKernel();
const daemon = useDaemonHeartbeat({ autoStart: false });
const store = useCiLogsStore();
store.retainStream();

const nowMs = ref(Date.now());
const statusFilter = ref<StatusFilter>('all');
const searchQuery = ref('');
const selectedJobId = ref('__all__');
const schemaOpen = ref(false);
const clearDialogOpen = ref(false);
const deleteTargetRecord = ref<null | WorkflowRunRecord>(null);
const deletingRunId = ref<null | string>(null);
const clearingAll = ref(false);
let ticker: null | ReturnType<typeof setInterval> = null;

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

const visibleRuns = computed<WorkflowRunRecord[]>(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return store.filteredRunRecords.filter((record) => {
    if (statusFilter.value !== 'all' && record.status !== statusFilter.value) {
      return false;
    }
    if (!q) return true;
    const num = `#${record.runNumber}`;
    return (
      num.includes(q) ||
      record.title.toLowerCase().includes(q) ||
      record.target.toLowerCase().includes(q) ||
      record.gitRef.toLowerCase().includes(q)
    );
  });
});

function openRun(runId: string) {
  void router?.push({ name: 'ActionsRunDetail', params: { runId } });
}

async function triggerAndNotify(
  payload: { jobId?: string; suite?: CiSuiteTarget; workflowId?: string },
  label: string,
) {
  const runId = await store.runWorkflow(payload);
  if (runId === null) {
    kernel.events.notify('error', store.error || $t('actions.run_failed'));
    return;
  }
  if (statusFilter.value !== 'all' && visibleRuns.value.length === 0) {
    statusFilter.value = 'all';
  }
  kernel.events.notify('success', $t('actions.run_started', { suite: label }));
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
  const ok = await store.stopActiveRun(runId);
  if (ok) {
    kernel.events.notify('info', $t('actions.stopped_ok'));
  } else {
    kernel.events.notify('error', store.error || $t('actions.run_failed'));
  }
}

function requestDeleteRecord(record: WorkflowRunRecord) {
  deleteTargetRecord.value = record;
}

async function handleConfirmDeleteRecord() {
  const record = deleteTargetRecord.value;
  if (!record) return;
  deletingRunId.value = record.runId;
  const ok = await store.deleteRun(record.runId);
  deletingRunId.value = null;
  deleteTargetRecord.value = null;
  if (ok) {
    kernel.events.notify(
      'info',
      $t('actions.deleted_run_ok', { num: record.runNumber }),
    );
  } else {
    kernel.events.notify('error', store.error || $t('actions.delete_failed'));
  }
}

async function handleClearAllLogs() {
  clearingAll.value = true;
  const ok = await store.clearAllRuns();
  clearingAll.value = false;
  clearDialogOpen.value = false;
  if (ok) {
    kernel.events.notify('info', $t('actions.cleared_all_ok'));
  } else {
    kernel.events.notify('error', store.error || $t('actions.delete_failed'));
  }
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
  <div class="flex flex-col gap-4 p-4 lg:p-6">
    <!-- Top Page Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div
          class="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card"
        >
          <CirclePlay class="size-5 text-primary" />
        </div>
        <div class="flex flex-col">
          <h1 class="text-xl font-semibold tracking-tight">
            {{ $t('actions.title') }}
          </h1>
          <p class="text-xs text-muted-foreground">
            {{ $t('actions.description') }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Button
          v-if="store.runRecords.length > 0"
          size="sm"
          variant="outline"
          :disabled="store.isRunning || clearingAll"
          @click="clearDialogOpen = true"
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
      </div>
    </div>

    <div
      v-if="store.error"
      class="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {{ store.error }}
    </div>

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
      class="grid items-start gap-4 lg:grid-cols-[260px_1px_minmax(0,1fr)]"
    >
      <!-- Left Workflows Sidebar -->
      <Queue class="gap-1.5 p-2 shadow-none">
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
      <div class="flex min-w-0 flex-col gap-3">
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
                {{ $t('actions.runs_count', { count: visibleRuns.length }) }}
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

        <!-- Filter Strip -->
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <Tabs v-model="statusFilter">
            <TabsList>
              <TabsTrigger value="all">
                {{ $t('actions.sev_all') }}
              </TabsTrigger>
              <TabsTrigger value="running">
                {{ $t('actions.status_running') }}
              </TabsTrigger>
              <TabsTrigger value="pass">
                {{ $t('actions.status_passed') }}
              </TabsTrigger>
              <TabsTrigger value="fail">
                {{ $t('actions.status_failed') }}
              </TabsTrigger>
              <TabsTrigger value="stopped">
                {{ $t('actions.status_stopped') }}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <InputGroup class="w-full sm:w-72">
            <InputGroupAddon align="inline-start">
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              v-model="searchQuery"
              :placeholder="$t('actions.search_runs_placeholder')"
            />
            <InputGroupAddon v-if="searchQuery" align="inline-end">
              <InputGroupButton
                type="button"
                size="icon-xs"
                :aria-label="$t('actions.clear_filters')"
                @click="searchQuery = ''"
              >
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <!-- Runs History Table -->
        <div
          v-if="visibleRuns.length > 0"
          class="overflow-hidden rounded-lg border bg-card"
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead class="w-[78px]">#</TableHead>
                <TableHead>{{ $t('actions.col_run') }}</TableHead>
                <TableHead class="hidden md:table-cell">
                  {{ $t('actions.col_ref') }}
                </TableHead>
                <TableHead class="w-[96px]">
                  {{ $t('actions.col_duration') }}
                </TableHead>
                <TableHead class="hidden w-[112px] sm:table-cell">
                  {{ $t('actions.col_when') }}
                </TableHead>
                <TableHead class="w-[88px] text-right">
                  {{ $t('actions.col_actions') }}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="record in visibleRuns"
                :key="record.runId"
                class="cursor-pointer"
                @click="openRun(record.runId)"
              >
                <TableCell class="font-mono text-xs tabular-nums">
                  <div class="flex items-center gap-2">
                    <RunStatusIcon :status="record.status" />
                    <span class="font-medium">#{{ record.runNumber }}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <div class="flex flex-col gap-0.5">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-medium">{{ record.title }}</span>
                      <Badge
                        v-if="record.errorCount > 0"
                        variant="destructive"
                        class="tabular-nums"
                      >
                        {{
                          $t('actions.step_err', { count: record.errorCount })
                        }}
                      </Badge>
                      <Badge
                        v-if="record.warnCount > 0"
                        variant="secondary"
                        class="tabular-nums"
                      >
                        {{
                          $t('actions.step_warn', { count: record.warnCount })
                        }}
                      </Badge>
                    </div>
                    <span class="font-mono text-xs text-muted-foreground">
                      {{ record.target }} ·
                      {{
                        $t('actions.jobs_count', {
                          count: record.jobsCount ?? record.jobs.length,
                        })
                      }}
                    </span>
                  </div>
                </TableCell>
                <TableCell class="hidden md:table-cell">
                  <Badge
                    v-if="record.gitRef"
                    variant="secondary"
                    class="font-mono"
                  >
                    {{ record.gitRef }}
                  </Badge>
                </TableCell>
                <TableCell class="text-xs text-muted-foreground tabular-nums">
                  {{ displayRecordDuration(record, nowMs) }}
                </TableCell>
                <TableCell
                  class="hidden text-xs text-muted-foreground tabular-nums sm:table-cell"
                >
                  {{ formatRunTimestamp(record.startedAt) || '—' }}
                </TableCell>
                <TableCell class="text-right" @click.stop>
                  <div class="flex items-center justify-end gap-1">
                    <Button
                      v-if="
                        record.status === 'running' && store.canStopActiveRun
                      "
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
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <Empty v-else class="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CirclePlay />
            </EmptyMedia>
            <EmptyTitle>{{ $t('actions.empty_title') }}</EmptyTitle>
            <EmptyDescription>{{ $t('actions.empty_desc') }}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent v-if="store.runnerAvailable">
            <Button
              size="sm"
              :disabled="store.isRunning || store.startingRun"
              @click="handleBannerRun()"
            >
              <Play data-icon="inline-start" />
              <span>{{ $t('actions.run_btn') }}</span>
            </Button>
          </EmptyContent>
        </Empty>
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

    <AlertDialog v-model:open="clearDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t('actions.clear_all_title') }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{ $t('actions.clear_all_desc') }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ $t('actions.cancel_btn') }}</AlertDialogCancel>
          <AlertDialogAction
            :disabled="clearingAll"
            @click="handleClearAllLogs()"
          >
            {{ $t('actions.clear_all_confirm') }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog
      :open="deleteTargetRecord !== null"
      @update:open="(val) => !val && (deleteTargetRecord = null)"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t('actions.delete_run_title') }}
          </AlertDialogTitle>
          <AlertDialogDescription v-if="deleteTargetRecord">
            {{
              $t('actions.delete_run_desc', {
                num: deleteTargetRecord.runNumber,
              })
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel @click="deleteTargetRecord = null">
            {{ $t('actions.cancel_btn') }}
          </AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            :disabled="deletingRunId !== null"
            @click="handleConfirmDeleteRecord()"
          >
            {{ $t('actions.delete_run_btn') }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

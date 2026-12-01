<script lang="ts" setup>
import type { CiSuiteTarget } from '../api/ci-logs';
import type {
  CiLineSeverity,
  CiLogLine,
  CiLogRun,
  CiSeverityFilter,
  CiStepBlock,
} from '../utils/ci-log-parser';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { useBackgroundTasks, useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Label,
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
  Shimmer,
  StackTrace,
  StackTraceActions,
  StackTraceContent,
  StackTraceCopyButton,
  StackTraceError,
  StackTraceErrorMessage,
  StackTraceErrorType,
  StackTraceExpandButton,
  StackTraceFrames,
  StackTraceHeader,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Task,
  TaskContent,
  TaskTrigger,
  Terminal,
  TerminalActions,
  TerminalContent,
  TerminalCopyButton,
  TerminalHeader,
  TerminalStatus,
  TerminalTitle,
  TestResults,
  TestResultsHeader,
  TestResultsProgress,
  TestResultsSummary,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  ChevronDown,
  CircleDashed,
  FileCode2,
  FileText,
  FilterX,
  LayoutList,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Square,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from '@lucide/vue';

import RunStatusIcon from '../components/RunStatusIcon.vue';
import WorkflowSchemaDialog from '../components/WorkflowSchemaDialog.vue';
import { $t } from '../locales';
import { ALL_FILTER_VALUE, useCiLogsStore } from '../stores/ci-logs';
import {
  displayRecordDuration,
  displayRunDuration,
  displayStepDuration,
  formatRunTimestamp,
  statusBadgeVariant,
} from '../utils/ci-formatters';
import {
  extractErrorTrace,
  splitHighlightSegments,
} from '../utils/ci-log-parser';

defineOptions({ name: 'ActionsRunDetailView' });

const SUMMARY_TAB = '__summary__';
const STACK_FRAME_LINE_RE = /\bat\s+/m;
const MAX_FILTERED_LINES = 500;

const route = useRoute();
const router = useRouter();
const kernel = useKernel();
const store = useCiLogsStore();
const backgroundTasks = useBackgroundTasks({ autoStart: false });

const activeJobKey = ref(SUMMARY_TAB);
const openSteps = ref<Record<string, boolean>>({});
const expandedTerminals = ref<Record<string, boolean>>({});
const expandedFilteredSteps = ref<Record<string, boolean>>({});
const rawLogOpen = ref(false);
const schemaOpen = ref(false);
const nowMs = ref(Date.now());
let elapsedTimer: null | ReturnType<typeof setInterval> = null;

const runIdParam = computed(() => {
  const param = route?.params?.runId ?? route?.params?.suite;
  return typeof param === 'string' && param.length > 0 ? param : '';
});

const record = computed(
  () =>
    (runIdParam.value ? store.runById(runIdParam.value) : null) ??
    store.runRecords[0] ??
    null,
);

const workflowSchema = computed(() =>
  record.value ? store.workflowById(record.value.workflowId) : null,
);

const ciOnlyJobs = computed(() => {
  if (!workflowSchema.value) return [];
  return workflowSchema.value.jobs.filter(
    (job) => !job.localSuite && !job.steps.some((step) => step.localRunnable),
  );
});

const activeJob = computed<CiLogRun | null>(() => {
  const rec = record.value;
  if (!rec || activeJobKey.value === SUMMARY_TAB) return null;
  return rec.jobs.find((job) => job.suite === activeJobKey.value) ?? null;
});

watch(
  record,
  (rec) => {
    if (!rec) {
      activeJobKey.value = SUMMARY_TAB;
      return;
    }
    if (
      activeJobKey.value !== SUMMARY_TAB &&
      rec.jobs.some((job) => job.suite === activeJobKey.value)
    ) {
      return;
    }
    activeJobKey.value =
      rec.jobs.length === 1 && rec.jobs[0] ? rec.jobs[0].suite : SUMMARY_TAB;
  },
  { immediate: true },
);

watch(activeJobKey, () => {
  store.resetFilters();
});

const summaryTotals = computed(() => {
  const jobs = record.value?.jobs ?? [];
  return {
    failed: jobs.filter((job) => job.status === 'fail').length,
    passed: jobs.filter((job) => job.status === 'pass').length,
    skipped: jobs.filter((job) => job.status === 'running').length,
    total: jobs.length,
  };
});

const availableScopes = computed(() => store.scopesForRun(activeJob.value));
const filteredSteps = computed(() => store.filterRunSteps(activeJob.value));

const hasActiveFilter = computed(
  () =>
    store.selectedStep !== ALL_FILTER_VALUE ||
    store.scopeFilter !== ALL_FILTER_VALUE ||
    store.severityFilter !== 'all' ||
    store.searchQuery.trim().length > 0,
);

const visibleSteps = computed(() =>
  hasActiveFilter.value
    ? filteredSteps.value.filter((entry) => entry.filteredLines.length > 0)
    : filteredSteps.value,
);

const jobSummaryData = computed(() => {
  const job = activeJob.value;
  if (!job) return { failed: 0, passed: 0, skipped: 0, total: 0 };
  return {
    failed: job.steps.filter((s) => s.status === 'fail').length,
    passed: job.steps.filter((s) => s.status === 'pass').length,
    skipped: job.steps.filter((s) => s.status === 'running').length,
    total: job.steps.length,
  };
});

function percentOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

const isActiveStreaming = computed(
  () => store.isRunning || record.value?.status === 'running',
);

watch(
  isActiveStreaming,
  (active) => {
    if (elapsedTimer) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
    if (active) {
      nowMs.value = Date.now();
      elapsedTimer = setInterval(() => {
        nowMs.value = Date.now();
      }, 1000);
    }
  },
  { immediate: true },
);

function isStepOpen(stepName: string, status: CiStepBlock['status']) {
  if (hasActiveFilter.value) return true;
  if (stepName in openSteps.value) {
    return Boolean(openSteps.value[stepName]);
  }
  return status === 'fail' || status === 'running';
}

function setStepOpen(stepName: string, open: boolean) {
  openSteps.value = { ...openSteps.value, [stepName]: open };
}

function lineSeverityClass(severity: CiLineSeverity): string {
  switch (severity) {
    case 'error': {
      return 'bg-destructive/15 text-red-300';
    }
    case 'pass': {
      return 'text-emerald-400';
    }
    case 'warn': {
      return 'bg-amber-500/15 text-amber-300';
    }
    default: {
      return 'text-zinc-200';
    }
  }
}

function stepOutputText(lines: CiLogLine[]): string {
  return lines.map((line) => line.text).join('\n');
}

function visibleFilteredLines(
  stepName: string,
  lines: CiLogLine[],
): CiLogLine[] {
  if (
    expandedFilteredSteps.value[stepName] ||
    lines.length <= MAX_FILTERED_LINES
  ) {
    return lines;
  }
  return lines.slice(-MAX_FILTERED_LINES);
}

function stepErrorTrace(step: CiStepBlock): string {
  return step.status === 'fail' ? extractErrorTrace(step.lines) : '';
}

function hasStackFrames(trace: string): boolean {
  return STACK_FRAME_LINE_RE.test(trace);
}

async function handleRerun() {
  const rec = record.value;
  if (!rec) return;
  const payload = rec.workflowId
    ? { jobId: rec.jobId ?? undefined, workflowId: rec.workflowId }
    : { suite: (rec.target || 'all') as CiSuiteTarget };
  const nextRunId = await store.runWorkflow(payload);
  if (nextRunId === null) {
    kernel.events.notify('error', store.error || $t('actions.run_failed'));
    return;
  }
  kernel.events.notify(
    'success',
    $t('actions.run_started', { suite: rec.title }),
  );
  if (nextRunId) {
    await router?.replace({
      name: 'ActionsRunDetail',
      params: { runId: nextRunId },
    });
  }
}

async function handleRunSchemaJob(payload: {
  jobId: string;
  workflowId: string;
}) {
  const nextRunId = await store.runWorkflow(payload);
  if (nextRunId === null) {
    kernel.events.notify('error', store.error || $t('actions.run_failed'));
    return;
  }
  schemaOpen.value = false;
  kernel.events.notify(
    'success',
    $t('actions.run_started', { suite: payload.jobId }),
  );
  if (nextRunId) {
    await router?.push({
      name: 'ActionsRunDetail',
      params: { runId: nextRunId },
    });
  }
}

const activePid = computed(() => {
  const rec = record.value;
  if (!rec || rec.status !== 'running') return null;
  return (
    backgroundTasks.processes.value.find((p) => p.runId === rec.runId)?.pid ??
    null
  );
});

async function handleStopRun() {
  const ok = await store.stopActiveRun(record.value?.runId);
  if (ok) {
    kernel.events.notify('info', $t('actions.stopped_ok'));
  } else {
    kernel.events.notify('error', store.error || $t('actions.run_failed'));
  }
}

async function handleDeleteCurrentRun() {
  const rec = record.value;
  if (!rec || rec.status === 'running') return;
  const ok = await store.deleteRun(rec.runId);
  if (ok) {
    kernel.events.notify(
      'info',
      $t('actions.deleted_run_ok', { num: rec.runNumber }),
    );
    await router?.push({ name: 'ActionsRuns' });
  } else {
    kernel.events.notify('error', store.error || $t('actions.delete_failed'));
  }
}

function goBack() {
  void router?.push({ name: 'ActionsRuns' });
}

function handleGlobalKeydown(event: KeyboardEvent) {
  const tag = (event.target as HTMLElement | null)?.tagName;
  if (event.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
    event.preventDefault();
    document.querySelector<HTMLInputElement>('#ci-search-input')?.focus();
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleGlobalKeydown);
  if (store.runRecords.length === 0) {
    await store.fetchLogs();
  }
  const current = record.value;
  if (current && !current.rawContent) {
    await store.fetchRunDetail(current.runId);
  }
});

watch(runIdParam, (nextId) => {
  if (!nextId) return;
  const target = store.runById(nextId);
  if (target && !target.rawContent) {
    void store.fetchRunDetail(target.runId);
  }
});

onBeforeUnmount(() => {
  if (elapsedTimer) {
    clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
  store.disposeStream();
  window.removeEventListener('keydown', handleGlobalKeydown);
});
</script>

<template>
  <div class="flex flex-col gap-4 p-4 lg:p-6">
    <!-- Top Detail Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" @click="goBack()">
          <ArrowLeft data-icon="inline-start" />
          <span>{{ $t('actions.back_to_runs') }}</span>
        </Button>
        <Separator
          orientation="vertical"
          class="hidden data-[orientation=vertical]:h-4 sm:block"
        />
        <template v-if="record">
          <RunStatusIcon :status="record.status" />
          <Badge variant="outline" class="font-mono tabular-nums">
            #{{ record.runNumber }}
          </Badge>
          <Badge
            v-if="activePid"
            variant="secondary"
            class="font-mono tabular-nums"
          >
            PID {{ activePid }}
          </Badge>
          <span class="text-sm font-semibold">{{ record.title }}</span>
          <Badge v-if="record.gitRef" variant="secondary" class="font-mono">
            {{ record.gitRef }}
          </Badge>
          <Badge :variant="statusBadgeVariant(record.status)" class="uppercase">
            {{ record.status }}
          </Badge>
        </template>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          v-if="workflowSchema"
          size="sm"
          variant="outline"
          @click="schemaOpen = true"
        >
          <FileCode2 data-icon="inline-start" />
          <span>{{ $t('actions.workflow_schema_btn') }}</span>
        </Button>
        <Button
          v-if="store.canStopActiveRun && record?.status === 'running'"
          size="sm"
          variant="destructive"
          @click="handleStopRun()"
        >
          <Square data-icon="inline-start" />
          <span>{{ $t('actions.stop_btn') }}</span>
        </Button>
        <Button
          v-if="store.runnerAvailable && record"
          size="sm"
          variant="outline"
          :disabled="store.isRunning || store.startingRun"
          @click="handleRerun()"
        >
          <RotateCcw data-icon="inline-start" />
          <span>{{ $t('actions.rerun_btn') }}</span>
        </Button>
        <Button
          v-if="record"
          size="sm"
          variant="outline"
          @click="rawLogOpen = true"
        >
          <FileText data-icon="inline-start" />
          <span>{{ $t('actions.view_raw_btn') }}</span>
        </Button>
        <Button
          v-if="record && record.status !== 'running'"
          size="sm"
          variant="outline"
          class="hover:text-destructive"
          @click="handleDeleteCurrentRun()"
        >
          <Trash2 data-icon="inline-start" />
          <span>{{ $t('actions.delete_run_btn') }}</span>
        </Button>
      </div>
    </div>

    <div
      v-if="record"
      class="grid items-start gap-4 lg:grid-cols-[248px_1px_minmax(0,1fr)]"
    >
      <!-- Left Summary & Jobs Sidebar -->
      <Queue class="gap-1.5 p-2 shadow-none">
        <QueueList class="pr-0">
          <QueueItem
            class="w-full py-1.5"
            :class="[
              activeJobKey === SUMMARY_TAB
                ? 'bg-accent text-accent-foreground hover:bg-accent'
                : '',
            ]"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
              @click="activeJobKey = SUMMARY_TAB"
            >
              <div class="flex items-center gap-2">
                <LayoutList class="size-4 shrink-0 text-primary" />
                <QueueItemContent class="font-medium">
                  {{ $t('actions.summary_nav') }}
                </QueueItemContent>
              </div>
              <Badge variant="secondary" class="tabular-nums">
                {{ record.jobs.length }}
              </Badge>
            </button>
          </QueueItem>
        </QueueList>

        <QueueSection default-open>
          <QueueSectionTrigger class="px-2.5 py-1.5">
            <QueueSectionLabel
              :count="record.jobs.length"
              :label="$t('actions.jobs_nav')"
            />
          </QueueSectionTrigger>
          <QueueSectionContent>
            <QueueList class="mt-1 pr-0">
              <QueueItem
                v-for="job in record.jobs"
                :key="job.suite"
                class="w-full py-1.5"
                :class="[
                  activeJobKey === job.suite
                    ? 'bg-accent text-accent-foreground hover:bg-accent'
                    : '',
                ]"
              >
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                  @click="activeJobKey = job.suite"
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <RunStatusIcon :status="job.status" />
                    <div class="flex min-w-0 flex-col">
                      <QueueItemContent class="truncate font-medium capitalize">
                        {{ job.suite }}
                      </QueueItemContent>
                      <QueueItemDescription class="text-xs tabular-nums">
                        {{
                          $t('actions.steps_count', { count: job.steps.length })
                        }}
                      </QueueItemDescription>
                    </div>
                  </div>
                  <span
                    class="shrink-0 text-xs text-muted-foreground tabular-nums"
                  >
                    {{ displayRunDuration(job, nowMs) }}
                  </span>
                </button>
              </QueueItem>

              <QueueItem
                v-for="skippedJob in ciOnlyJobs"
                :key="skippedJob.id"
                class="w-full py-1.5 opacity-60"
              >
                <div class="flex w-full items-center justify-between gap-2">
                  <div class="flex min-w-0 items-center gap-2">
                    <CircleDashed
                      class="size-4 shrink-0 text-muted-foreground"
                    />
                    <QueueItemContent class="truncate text-xs">
                      {{ skippedJob.name }}
                    </QueueItemContent>
                  </div>
                  <Badge variant="outline" class="shrink-0 text-xs">
                    {{ $t('actions.ci_only_badge') }}
                  </Badge>
                </div>
              </QueueItem>
            </QueueList>
          </QueueSectionContent>
        </QueueSection>
      </Queue>

      <Separator orientation="vertical" class="hidden self-stretch lg:block" />

      <!-- Right Detail Panel -->
      <div class="flex min-w-0 flex-col gap-4">
        <!-- SUMMARY TAB -->
        <template v-if="activeJobKey === SUMMARY_TAB">
          <TestResults :summary="summaryTotals">
            <TestResultsHeader class="border-b-0 pb-2">
              <div class="flex flex-wrap items-center gap-2">
                <RunStatusIcon :status="record.status" />
                <span class="font-medium">{{ record.title }}</span>
                <span class="text-xs text-muted-foreground tabular-nums">
                  {{ displayRecordDuration(record, nowMs) }}
                </span>
                <span
                  v-if="formatRunTimestamp(record.startedAt)"
                  class="text-xs text-muted-foreground tabular-nums"
                >
                  · {{ formatRunTimestamp(record.startedAt) }}
                </span>
              </div>
              <TestResultsSummary />
            </TestResultsHeader>
            <div class="flex flex-col gap-2 px-4 pb-3">
              <TestResultsProgress />
            </div>
          </TestResults>

          <div class="grid gap-3 md:grid-cols-2">
            <Card
              v-for="job in record.jobs"
              :key="job.suite"
              class="cursor-pointer gap-0 py-0 transition-colors hover:bg-muted/40"
              @click="activeJobKey = job.suite"
            >
              <CardContent class="flex items-center justify-between gap-3 p-4">
                <div class="flex min-w-0 items-center gap-2.5">
                  <RunStatusIcon :status="job.status" />
                  <div class="flex min-w-0 flex-col">
                    <span class="truncate text-sm font-medium capitalize">
                      {{ job.suite }}
                    </span>
                    <span class="text-xs text-muted-foreground tabular-nums">
                      {{
                        $t('actions.steps_count', { count: job.steps.length })
                      }}
                    </span>
                  </div>
                </div>
                <div class="flex shrink-0 items-center gap-2">
                  <Badge
                    v-if="job.errorCount > 0"
                    variant="destructive"
                    class="tabular-nums"
                  >
                    {{ $t('actions.step_err', { count: job.errorCount }) }}
                  </Badge>
                  <span class="text-xs text-muted-foreground tabular-nums">
                    {{ displayRunDuration(job, nowMs) }}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </template>

        <!-- SELECTED JOB LOGS VIEW -->
        <template v-else-if="activeJob">
          <TestResults :summary="jobSummaryData">
            <TestResultsHeader class="border-b-0 pb-2">
              <div class="flex flex-wrap items-center gap-2">
                <RunStatusIcon :status="activeJob.status" />
                <span class="font-medium capitalize">{{
                  activeJob.suite
                }}</span>
                <Badge
                  :variant="statusBadgeVariant(activeJob.status)"
                  class="uppercase"
                >
                  {{ activeJob.status }}
                </Badge>
                <span class="text-xs text-muted-foreground tabular-nums">
                  {{ displayRunDuration(activeJob, nowMs) }} ·
                  {{
                    $t('actions.lines_count', { count: activeJob.lineCount })
                  }}
                </span>
              </div>
              <TestResultsSummary />
            </TestResultsHeader>
            <div class="flex flex-col gap-2 px-4 pb-3">
              <TestResultsProgress />
              <div
                class="flex items-center justify-between text-xs text-muted-foreground tabular-nums"
              >
                <span>
                  {{
                    $t('actions.steps_passed_summary', {
                      passed: jobSummaryData.passed,
                      total: jobSummaryData.total,
                    })
                  }}
                </span>
                <span
                  >{{
                    percentOf(jobSummaryData.passed, jobSummaryData.total)
                  }}%</span
                >
              </div>
            </div>
          </TestResults>

          <!-- Filter Strip -->
          <Card class="gap-0 py-0">
            <CardContent class="flex flex-col gap-3 p-3">
              <div class="flex flex-wrap items-center justify-between gap-2.5">
                <Tabs
                  :model-value="store.severityFilter"
                  @update:model-value="
                    (val) => (store.severityFilter = val as CiSeverityFilter)
                  "
                >
                  <TabsList>
                    <TabsTrigger value="all">
                      {{ $t('actions.sev_all') }}
                    </TabsTrigger>
                    <TabsTrigger value="error">
                      {{ $t('actions.sev_error') }}
                    </TabsTrigger>
                    <TabsTrigger value="warn">
                      {{ $t('actions.sev_warn') }}
                    </TabsTrigger>
                    <TabsTrigger value="summary">
                      {{ $t('actions.sev_summary') }}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>

                <Select
                  v-if="activeJob.steps.length > 0"
                  :key="activeJob.suite"
                  v-model="store.selectedStep"
                >
                  <SelectTrigger size="sm" class="w-full sm:w-[220px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem :value="ALL_FILTER_VALUE">
                        {{
                          $t('actions.all_steps', {
                            count: activeJob.steps.length,
                          })
                        }}
                      </SelectItem>
                      <SelectItem
                        v-for="step in activeJob.steps"
                        :key="step.name"
                        :value="step.name"
                      >
                        {{ step.name }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <Separator />

              <div class="flex flex-wrap items-center gap-2.5">
                <InputGroup class="min-w-[220px] flex-1">
                  <InputGroupAddon align="inline-start">
                    <Search />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="ci-search-input"
                    v-model="store.searchQuery"
                    :placeholder="$t('actions.search_placeholder')"
                  />
                  <InputGroupAddon v-if="store.searchQuery" align="inline-end">
                    <InputGroupButton
                      type="button"
                      size="icon-xs"
                      :aria-label="$t('actions.clear_filters')"
                      @click="store.searchQuery = ''"
                    >
                      <X />
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>

                <Select
                  :key="`scope-${activeJob.suite}`"
                  v-model="store.scopeFilter"
                >
                  <SelectTrigger size="sm" class="w-full sm:w-[200px]">
                    <SelectValue :placeholder="$t('actions.all_scopes')" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem :value="ALL_FILTER_VALUE">
                        {{ $t('actions.all_scopes') }}
                      </SelectItem>
                      <SelectItem
                        v-for="scope in availableScopes"
                        :key="scope"
                        :value="scope"
                      >
                        {{ scope }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>

                <Separator
                  orientation="vertical"
                  class="hidden data-[orientation=vertical]:h-5 sm:block"
                />

                <div class="flex shrink-0 items-center gap-3">
                  <div class="flex items-center gap-1.5">
                    <Switch id="ci-regex-toggle" v-model="store.regexEnabled" />
                    <Label
                      for="ci-regex-toggle"
                      class="cursor-pointer text-xs whitespace-nowrap"
                    >
                      {{ $t('actions.regex_label') }}
                    </Label>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <Switch id="ci-hide-noise" v-model="store.hideNoise" />
                    <Label
                      for="ci-hide-noise"
                      class="cursor-pointer text-xs whitespace-nowrap"
                    >
                      {{ $t('actions.hide_noise') }}
                    </Label>
                  </div>
                </div>

                <Button
                  v-if="hasActiveFilter"
                  size="sm"
                  variant="ghost"
                  @click="store.resetFilters()"
                >
                  <FilterX data-icon="inline-start" />
                  <span>{{ $t('actions.clear_filters') }}</span>
                </Button>
              </div>

              <p v-if="store.searchError" class="text-sm text-destructive">
                {{ store.searchError }}
              </p>
            </CardContent>
          </Card>

          <!-- Job Summary Text -->
          <Card v-if="store.severityFilter === 'summary'">
            <CardHeader>
              <CardTitle class="flex items-center gap-2 text-sm font-medium">
                <FileText class="size-4 text-primary" />
                <span>{{ $t('actions.summary_title') }}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div class="rounded-lg border bg-muted/30 p-3 font-mono text-sm">
                <p
                  v-for="(line, idx) in activeJob.summaryLines"
                  :key="idx"
                  class="py-0.5"
                  :class="[
                    line.includes('[FAIL')
                      ? 'text-destructive'
                      : 'text-emerald-600 dark:text-emerald-400',
                  ]"
                >
                  {{ line }}
                </p>
                <p
                  v-if="activeJob.summaryLines.length === 0"
                  class="text-muted-foreground"
                >
                  {{ $t('actions.no_summary') }}
                </p>
              </div>
            </CardContent>
          </Card>

          <!-- Job Steps & Terminals -->
          <template v-else>
            <div v-if="visibleSteps.length > 0" class="flex flex-col gap-3">
              <Task
                v-for="{ step, filteredLines } in visibleSteps"
                :key="step.name"
                :open="isStepOpen(step.name, step.status)"
                @update:open="(open) => setStepOpen(step.name, open)"
              >
                <div class="rounded-lg border bg-card">
                  <TaskTrigger
                    :title="step.name"
                    class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                  >
                    <button
                      type="button"
                      class="group flex w-full cursor-pointer items-center justify-between gap-3 text-left"
                    >
                      <div class="flex min-w-0 items-center gap-2.5">
                        <RunStatusIcon :status="step.status" />
                        <span class="truncate text-sm font-medium">
                          {{ step.name }}
                        </span>
                        <span
                          class="hidden truncate font-mono text-xs text-muted-foreground md:inline"
                        >
                          {{ step.command }}
                        </span>
                      </div>

                      <div class="flex shrink-0 items-center gap-2">
                        <Badge
                          v-if="step.errorCount > 0"
                          variant="destructive"
                          class="tabular-nums"
                        >
                          {{
                            $t('actions.step_err', { count: step.errorCount })
                          }}
                        </Badge>
                        <Badge
                          v-if="step.warnCount > 0"
                          variant="secondary"
                          class="tabular-nums"
                        >
                          {{
                            $t('actions.step_warn', { count: step.warnCount })
                          }}
                        </Badge>
                        <span
                          class="text-xs text-muted-foreground tabular-nums"
                          :class="[
                            step.status === 'running' &&
                              'font-medium text-primary',
                          ]"
                        >
                          {{ displayStepDuration(step, activeJob, nowMs) }}
                        </span>
                        <ChevronDown
                          class="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
                        />
                      </div>
                    </button>
                  </TaskTrigger>

                  <TaskContent class="px-4 pb-4">
                    <Separator class="mb-3" />
                    <div class="flex flex-col gap-3">
                      <StackTrace
                        v-if="stepErrorTrace(step)"
                        :trace="stepErrorTrace(step)"
                        default-open
                      >
                        <StackTraceHeader>
                          <StackTraceError>
                            <StackTraceErrorType />
                            <StackTraceErrorMessage />
                          </StackTraceError>
                          <StackTraceActions>
                            <StackTraceCopyButton />
                            <StackTraceExpandButton />
                          </StackTraceActions>
                        </StackTraceHeader>
                        <StackTraceContent :max-height="260">
                          <StackTraceFrames
                            v-if="hasStackFrames(stepErrorTrace(step))"
                          />
                          <pre
                            v-else
                            class="p-3 text-xs leading-5 break-words whitespace-pre-wrap text-foreground/90"
                            >{{ stepErrorTrace(step) }}</pre>
                        </StackTraceContent>
                      </StackTrace>

                      <Terminal
                        v-if="filteredLines.length > 0"
                        :output="stepOutputText(filteredLines)"
                        :is-streaming="step.status === 'running'"
                        :auto-scroll="step.status === 'running'"
                      >
                        <TerminalHeader>
                          <TerminalTitle class="min-w-0 truncate text-xs">
                            <span class="truncate">{{ step.command }}</span>
                          </TerminalTitle>
                          <div class="flex shrink-0 items-center gap-1.5">
                            <TerminalStatus>
                              <Shimmer class="text-xs text-zinc-400">
                                {{ $t('actions.live_streaming') }}
                              </Shimmer>
                            </TerminalStatus>
                            <TerminalActions>
                              <Button
                                size="icon"
                                variant="ghost"
                                class="size-7 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                                :aria-label="
                                  expandedTerminals[step.name]
                                    ? $t('actions.collapse_output')
                                    : $t('actions.expand_output')
                                "
                                @click="
                                  expandedTerminals[step.name] =
                                    !expandedTerminals[step.name]
                                "
                              >
                                <Minimize2
                                  v-if="expandedTerminals[step.name]"
                                />
                                <Maximize2 v-else />
                              </Button>
                              <TerminalCopyButton />
                            </TerminalActions>
                          </div>
                        </TerminalHeader>

                        <TerminalContent
                          v-if="store.searchMatcher || hasActiveFilter"
                          class="p-3 font-mono text-xs leading-5"
                          :class="[
                            expandedTerminals[step.name]
                              ? 'max-h-none'
                              : 'max-h-[42rem]',
                          ]"
                        >
                          <div
                            v-if="
                              !expandedFilteredSteps[step.name] &&
                              filteredLines.length > MAX_FILTERED_LINES
                            "
                            class="mb-2 flex items-center justify-between gap-2 rounded border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-xs text-zinc-400"
                          >
                            <span class="tabular-nums">
                              {{
                                $t('actions.truncated_lines_hint', {
                                  shown: MAX_FILTERED_LINES,
                                  total: filteredLines.length,
                                })
                              }}
                            </span>
                            <button
                              type="button"
                              class="cursor-pointer font-medium text-zinc-200 underline-offset-2 hover:underline"
                              @click="expandedFilteredSteps[step.name] = true"
                            >
                              {{ $t('actions.show_all_lines') }}
                            </button>
                          </div>
                          <div class="flex flex-col">
                            <div
                              v-for="line in visibleFilteredLines(
                                step.name,
                                filteredLines,
                              )"
                              :key="line.lineNo"
                              class="grid grid-cols-[48px_minmax(0,1fr)] gap-2 rounded px-1.5 py-0.5 hover:bg-zinc-900"
                              :class="[lineSeverityClass(line.severity)]"
                            >
                              <span
                                class="text-right text-zinc-500 select-none tabular-nums"
                              >
                                {{ line.lineNo }}
                              </span>
                              <span
                                class="min-w-0 break-words whitespace-pre-wrap"
                              >
                                <template
                                  v-for="(seg, sIdx) in splitHighlightSegments(
                                    line.text,
                                    store.searchMatcher,
                                  )"
                                  :key="sIdx"
                                >
                                  <mark
                                    v-if="seg.match"
                                    class="rounded bg-primary/40 px-0.5 text-zinc-50"
                                    >{{ seg.text }}</mark
                                  >
                                  <template v-else>{{ seg.text }}</template>
                                </template>
                              </span>
                            </div>
                          </div>
                        </TerminalContent>
                        <TerminalContent
                          v-else
                          class="p-3 font-mono text-xs leading-5"
                          :class="[
                            expandedTerminals[step.name]
                              ? 'max-h-none'
                              : 'max-h-[42rem]',
                          ]"
                        />
                      </Terminal>

                      <div
                        v-else-if="
                          step.status === 'running' && !hasActiveFilter
                        "
                        class="flex items-center justify-center rounded-md border border-dashed px-3 py-4"
                      >
                        <Shimmer class="text-xs text-muted-foreground">
                          {{ $t('actions.waiting_step_output') }}
                        </Shimmer>
                      </div>

                      <p
                        v-else
                        class="rounded-md border border-dashed px-3 py-4 text-center text-xs text-muted-foreground"
                      >
                        {{ $t('actions.no_matching_lines') }}
                      </p>
                    </div>
                  </TaskContent>
                </div>
              </Task>
            </div>

            <Empty v-else class="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <TerminalIcon />
                </EmptyMedia>
                <EmptyTitle>{{ $t('actions.empty_title') }}</EmptyTitle>
                <EmptyDescription>
                  {{ $t('actions.empty_desc') }}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </template>
        </template>
      </div>
    </div>

    <Empty v-else class="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <TerminalIcon />
        </EmptyMedia>
        <EmptyTitle>{{ $t('actions.run_not_found') }}</EmptyTitle>
        <EmptyDescription>
          {{ $t('actions.run_not_found_desc') }}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>

    <Dialog v-if="record" v-model:open="rawLogOpen">
      <DialogContent class="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {{ record.logFile || $t('actions.view_raw_btn') }}
          </DialogTitle>
          <DialogDescription>
            {{ $t('actions.raw_log_desc') }}
          </DialogDescription>
        </DialogHeader>
        <Terminal :output="record.rawContent" :auto-scroll="false">
          <TerminalHeader>
            <TerminalTitle class="text-xs">
              {{ record.logFile || $t('actions.view_raw_btn') }}
            </TerminalTitle>
            <TerminalActions>
              <TerminalCopyButton />
            </TerminalActions>
          </TerminalHeader>
          <TerminalContent
            class="max-h-[65vh] p-3 font-mono text-xs leading-5"
          />
        </Terminal>
      </DialogContent>
    </Dialog>

    <WorkflowSchemaDialog
      v-model:open="schemaOpen"
      :workflow="workflowSchema"
      :can-run="store.runnerAvailable"
      :disabled="store.isRunning || store.startingRun"
      @run-job="handleRunSchemaJob"
    />
  </div>
</template>

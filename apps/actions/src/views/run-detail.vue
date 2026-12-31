<script lang="ts" setup>
import type { CiSuiteTarget } from '../api/ci-logs';
import type { CiLogRun, CiSeverityFilter } from '../utils/ci-log-parser';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { confirm, EmptyState, useAsyncAction } from '@operon/common-ui';
import { useBackgroundTasks, useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  TestResults,
  TestResultsHeader,
  TestResultsProgress,
  TestResultsSummary,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  FileCode2,
  FileText,
  FilterX,
  RotateCcw,
  Search,
  Square,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from '@lucide/vue';

import LiveElapsedText from '../components/LiveElapsedText.vue';
import RunJobsSidebar from '../components/RunJobsSidebar.vue';
import RunRawLogDialog from '../components/RunRawLogDialog.vue';
import RunStatusIcon from '../components/RunStatusIcon.vue';
import RunStepList from '../components/RunStepList.vue';
import WorkflowSchemaDialog from '../components/WorkflowSchemaDialog.vue';
import { $t } from '../locales';
import { ALL_FILTER_VALUE, useCiLogsStore } from '../stores/ci-logs';
import { formatRunTimestamp, statusBadgeVariant } from '../utils/ci-formatters';

defineOptions({ name: 'ActionsRunDetailView' });

const SUMMARY_TAB = '__summary__';

const route = useRoute();
const router = useRouter();
const kernel = useKernel();
const store = useCiLogsStore();
store.retainStream();
const backgroundTasks = useBackgroundTasks({ autoStart: false });
const { execute: executeAction } = useAsyncAction();

watch(
  () => store.error,
  (message) => {
    if (!message) return;
    if (kernel.notifications?.push) {
      void kernel.notifications.push({
        body: message,
        channels: ['in-app', 'toast'],
        id: 'actions-run-detail-error',
        severity: 'error',
        title: $t('actions.error_title'),
      });
      return;
    }
    kernel.events?.notify('error', `${$t('actions.error_title')}: ${message}`);
  },
  { immediate: true },
);

const activeJobKey = ref(SUMMARY_TAB);
const rawLogOpen = ref(false);
const schemaOpen = ref(false);
const deletingRun = ref(false);

const runIdParam = computed(() => {
  const param = route?.params?.runId ?? route?.params?.suite;
  return typeof param === 'string' && param.length > 0 ? param : '';
});

const record = computed(() =>
  runIdParam.value
    ? store.runById(runIdParam.value)
    : (store.runRecords[0] ?? null),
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

async function triggerWorkflowAndNavigate(
  payload: { jobId?: string; suite?: CiSuiteTarget; workflowId?: string },
  options: { replace?: boolean; suiteLabel: string; trackingAction: string },
): Promise<boolean> {
  const result = await executeAction(() => store.runWorkflow(payload), {
    errorFallback: $t('actions.run_failed'),
    notifyLink: (runId) =>
      runId ? `/actions/runs/${encodeURIComponent(runId)}` : undefined,
    success: $t('actions.run_started', { suite: options.suiteLabel }),
    tracking: { action: options.trackingAction, view: 'ActionsRunDetail' },
  });
  if (!result.ok) return false;
  if (result.data) {
    const target = {
      name: 'ActionsRunDetail',
      params: { runId: result.data },
    };
    await (options.replace ? router?.replace(target) : router?.push(target));
  }
  return true;
}

async function handleRerun() {
  const rec = record.value;
  if (!rec) return;
  const payload = rec.workflowId
    ? { jobId: rec.jobId ?? undefined, workflowId: rec.workflowId }
    : { suite: (rec.target || 'all') as CiSuiteTarget };
  await triggerWorkflowAndNavigate(payload, {
    replace: true,
    suiteLabel: rec.title,
    trackingAction: 'rerunWorkflow',
  });
}

async function handleRunSchemaJob(payload: {
  jobId: string;
  workflowId: string;
}) {
  const ok = await triggerWorkflowAndNavigate(payload, {
    suiteLabel: payload.jobId,
    trackingAction: 'runSchemaJob',
  });
  if (ok) {
    schemaOpen.value = false;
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
  await executeAction(
    async () => {
      const stopped = await store.stopActiveRun(record.value?.runId);
      if (!stopped) {
        throw new Error($t('actions.run_failed'));
      }
    },
    {
      errorFallback: $t('actions.run_failed'),
      success: $t('actions.stopped_ok'),
      tracking: { action: 'stopActiveRun', view: 'ActionsRunDetail' },
    },
  );
}

async function requestDeleteCurrentRun() {
  const rec = record.value;
  if (!rec || rec.status === 'running') return;
  let deleted = false;
  await confirm({
    beforeClose: async ({ isConfirm }) => {
      if (!isConfirm) return true;
      deletingRun.value = true;
      try {
        const res = await executeAction(() => store.deleteRun(rec.runId), {
          errorFallback: $t('actions.delete_failed'),
          success: $t('actions.deleted_run_ok', { num: rec.runNumber }),
          tracking: { action: 'deleteRun', view: 'ActionsRunDetail' },
        });
        deleted = res.ok;
        return res.ok;
      } finally {
        deletingRun.value = false;
      }
    },
    cancelText: $t('actions.cancel_btn'),
    confirmText: $t('actions.delete_run_btn'),
    content: $t('actions.delete_run_desc', { num: rec.runNumber }),
    icon: 'warning',
    title: $t('actions.delete_run_title'),
  }).catch(() => {});
  if (deleted) {
    await router?.push({ name: 'ActionsRuns' });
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
  store.releaseStream();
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
          :disabled="deletingRun"
          @click="requestDeleteCurrentRun()"
        >
          <Trash2 data-icon="inline-start" />
          <span>{{ $t('actions.delete_run_btn') }}</span>
        </Button>
      </div>
    </div>

    <div
      v-if="store.loading && !record"
      class="grid gap-4 lg:grid-cols-[248px_minmax(0,1fr)]"
    >
      <Skeleton class="h-64 rounded-lg" />
      <Skeleton class="h-64 rounded-lg" />
    </div>

    <div
      v-else-if="record"
      class="grid items-start gap-4 lg:grid-cols-[248px_1px_minmax(0,1fr)]"
    >
      <RunJobsSidebar
        v-model:active-job-key="activeJobKey"
        :ci-only-jobs="ciOnlyJobs"
        :jobs="record.jobs"
        :summary-tab-key="SUMMARY_TAB"
      />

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
                  <LiveElapsedText
                    :running="record.status === 'running'"
                    :seconds="record.durationSeconds"
                    :started-at="record.startedAt"
                  />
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
                    <LiveElapsedText
                      :running="job.status === 'running'"
                      :seconds="job.totalSeconds"
                      :started-at="job.timestamp"
                    />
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
                  <LiveElapsedText
                    :running="activeJob.status === 'running'"
                    :seconds="activeJob.totalSeconds"
                    :started-at="activeJob.timestamp"
                  />
                  ·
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
                      : 'text-success',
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
          <RunStepList
            v-else
            :active-job="activeJob"
            :has-active-filter="hasActiveFilter"
            :search-matcher="store.searchMatcher"
            :steps="visibleSteps"
          />
        </template>
      </div>
    </div>

    <EmptyState
      v-else
      class="border"
      :description="$t('actions.run_not_found_desc')"
      :icon="TerminalIcon"
      :title="$t('actions.run_not_found')"
    />

    <RunRawLogDialog
      v-if="record"
      v-model:open="rawLogOpen"
      :log-file="record.logFile"
      :raw-content="record.rawContent"
    />

    <WorkflowSchemaDialog
      v-model:open="schemaOpen"
      :workflow="workflowSchema"
      :can-run="store.runnerAvailable"
      :disabled="store.isRunning || store.startingRun"
      @run-job="handleRunSchemaJob"
    />
  </div>
</template>

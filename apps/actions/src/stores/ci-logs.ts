import type {
  CiLogFileEntry,
  CiRunHistoryItem,
  CiRunPayload,
  CiSuiteTarget,
  WorkflowJobSchema,
  WorkflowSchema,
} from '../api/ci-logs';
import type {
  CiLogLine,
  CiLogRun,
  CiSeverityFilter,
  CiStepBlock,
  WorkflowRunRecord,
} from '../utils/ci-log-parser';

import { computed, ref } from 'vue';

import {
  isNetworkUnreachableError,
  useKernel,
  useProcessStream,
} from '@operon/kernel';

import { defineStore } from 'pinia';

import { createCiLogsApi } from '../api/ci-logs';
import {
  buildSearchMatcher,
  lineMatchesFilter,
  parseCiLogsResponse,
  parseSingleWorkflowRunRecord,
  parseWorkflowRunRecords,
  splitStreamBySuite,
} from '../utils/ci-log-parser';

export interface FilteredCiStep {
  filteredLines: CiLogLine[];
  step: CiStepBlock;
}

export const ALL_FILTER_VALUE = '__all__';

export const useCiLogsStore = defineStore('operon:ci-logs', () => {
  const kernel = useKernel();
  const api = createCiLogsApi(kernel.api);

  const logsDir = ref<null | string>(null);
  const rawRuns = ref<CiLogRun[]>([]);
  const rawRunsHistory = ref<CiRunHistoryItem[]>([]);
  const baseRunRecords = ref<WorkflowRunRecord[]>([]);
  const rawFiles = ref<CiLogFileEntry[]>([]);
  const rawCache = ref<Record<string, { at: string; hash: string }>>({});
  const workflows = ref<WorkflowSchema[]>([]);
  const selectedWorkflowFilter = ref<string>('all');
  const runnerAvailable = ref(false);
  const runningSuites = ref<string[]>([]);
  const runningRunIds = ref<string[]>([]);
  const targetSuite = ref<CiSuiteTarget>('all');
  const startingRun = ref(false);
  const runStartedAt = ref<null | number>(null);
  const followRunningSuite = ref(false);
  const loading = ref(false);
  const errorMessage = ref<null | string>(null);
  const lastFetchedAt = ref<null | string>(null);

  const selectedSuite = ref('');
  const selectedStep = ref(ALL_FILTER_VALUE);
  const severityFilter = ref<CiSeverityFilter>('all');
  const scopeFilter = ref(ALL_FILTER_VALUE);
  const searchQuery = ref('');
  const regexEnabled = ref(false);
  const hideNoise = ref(false);

  let autoSyncTimer: null | ReturnType<typeof setInterval> = null;
  let followUpTimer: null | ReturnType<typeof setTimeout> = null;
  let lastIncludeContent = true;

  function setAutoSync(active: boolean) {
    if (active && !processStream.connected.value) {
      if (autoSyncTimer) return;
      autoSyncTimer = setInterval(() => {
        if (processStream.connected.value) {
          setAutoSync(false);
          return;
        }
        void fetchLogs(true, lastIncludeContent);
      }, 4000);
      return;
    }
    if (autoSyncTimer) {
      clearInterval(autoSyncTimer);
      autoSyncTimer = null;
    }
  }

  const processStream = useProcessStream(kernel.api, {
    batchMs: 60,
    kind: 'ci',
    onExit: () => {
      runningSuites.value = [];
      runningRunIds.value = [];
      runStartedAt.value = null;
      followRunningSuite.value = false;
      setAutoSync(false);
      void fetchLogs(true, lastIncludeContent);
    },
  });

  const runRecords = computed<WorkflowRunRecord[]>(() => {
    const liveRunId = processStream.activeRunId.value;
    const liveText = processStream.isStreaming.value
      ? processStream.fullText.value
      : '';
    if (!liveRunId || !liveText) {
      return baseRunRecords.value;
    }

    const idx = baseRunRecords.value.findIndex((r) => r.runId === liveRunId);
    const historyItem = rawRunsHistory.value.find((h) => h.runId === liveRunId);
    if (idx === -1 || !historyItem) {
      return baseRunRecords.value;
    }

    const updated = [...baseRunRecords.value];
    updated[idx] = parseSingleWorkflowRunRecord(historyItem, {
      cache: rawCache.value,
      liveStreamRunId: liveRunId,
      liveStreamText: liveText,
      runningIds: new Set(runningRunIds.value),
      runningSuites: new Set(runningSuites.value),
    });
    return updated;
  });

  const filteredRunRecords = computed<WorkflowRunRecord[]>(() => {
    const filter = selectedWorkflowFilter.value;
    if (!filter || filter === 'all') return runRecords.value;
    return runRecords.value.filter(
      (record) => record.workflowId === filter || record.target === filter,
    );
  });

  const verificationWorkflows = computed(() =>
    workflows.value.filter((wf) => wf.category === 'ci'),
  );

  function workflowById(id: null | string): null | WorkflowSchema {
    if (!id) return null;
    return workflows.value.find((wf) => wf.id === id) ?? null;
  }

  function runById(idOrSuite: string): null | WorkflowRunRecord {
    return (
      runRecords.value.find(
        (record) =>
          record.runId === idOrSuite ||
          String(record.runNumber) === idOrSuite ||
          record.target === idOrSuite,
      ) ?? null
    );
  }

  const runs = computed<CiLogRun[]>(() => {
    const streamText = processStream.fullText.value;
    if (!processStream.isStreaming.value || !streamText) {
      return rawRuns.value;
    }

    const sections = splitStreamBySuite(streamText);
    const sectionEntries = Object.entries(sections);
    if (sectionEntries.length === 0) {
      return rawRuns.value;
    }

    const mergedFiles = [...rawFiles.value];
    const nowIso = new Date().toISOString();
    const activeSet = new Set(runningSuites.value);
    for (const [suite, liveContent] of sectionEntries) {
      activeSet.add(suite);
      const existingIdx = mergedFiles.findIndex((f) => f.suite === suite);
      const existing =
        existingIdx === -1 ? undefined : mergedFiles[existingIdx];
      if (existing) {
        if (liveContent.length >= existing.content.length) {
          mergedFiles[existingIdx] = {
            ...existing,
            content: liveContent,
            sizeBytes: liveContent.length,
            updatedAt: nowIso,
          };
        }
      } else {
        mergedFiles.push({
          content: liveContent,
          name: `ci-${suite}.log`,
          sizeBytes: liveContent.length,
          suite,
          updatedAt: nowIso,
        });
      }
    }

    return parseCiLogsResponse({
      cache: rawCache.value,
      files: mergedFiles,
      logsDir: logsDir.value,
      runningSuites: [...activeSet],
    });
  });

  const activeRun = computed<CiLogRun | null>(() => {
    const list = runs.value;
    if (list.length === 0) return null;
    if (followRunningSuite.value) {
      const running = list.find((run) => run.status === 'running');
      if (running) return running;
    }
    return (
      list.find((run) => run.suite === selectedSuite.value) ?? list[0] ?? null
    );
  });

  function scopesForRun(run: CiLogRun | null): string[] {
    if (!run) return [];
    const tags = new Set<string>();
    for (const step of run.steps) {
      for (const line of step.lines) {
        if (line.packageTag) tags.add(line.packageTag);
      }
    }
    return [...tags].toSorted();
  }

  const availableScopes = computed<string[]>(() =>
    scopesForRun(activeRun.value),
  );

  const searchState = computed(() =>
    buildSearchMatcher(searchQuery.value, regexEnabled.value),
  );

  function filterRunSteps(run: CiLogRun | null): FilteredCiStep[] {
    if (!run) return [];
    const stepTarget =
      selectedStep.value === ALL_FILTER_VALUE ? '' : selectedStep.value;
    const scopeTarget =
      scopeFilter.value === ALL_FILTER_VALUE ? '' : scopeFilter.value;
    const steps = stepTarget
      ? run.steps.filter((step) => step.name === stepTarget)
      : run.steps;

    return steps.map((step) => ({
      step,
      filteredLines: step.lines.filter((line) =>
        lineMatchesFilter(line, {
          hideNoise: hideNoise.value,
          matcher: searchState.value.matcher,
          scope: scopeTarget,
          severity: severityFilter.value,
        }),
      ),
    }));
  }

  const filteredSteps = computed<FilteredCiStep[]>(() =>
    filterRunSteps(activeRun.value),
  );

  const totalMatchedLines = computed(() =>
    filteredSteps.value.reduce(
      (sum, entry) => sum + entry.filteredLines.length,
      0,
    ),
  );

  function pickDefaultSuite(list: CiLogRun[]) {
    if (list.some((r) => r.suite === selectedSuite.value)) return;
    const running = list.find((r) => r.status === 'running');
    const failed = list.find((r) => r.status === 'fail');
    selectedSuite.value =
      running?.suite ?? failed?.suite ?? list[0]?.suite ?? '';
  }

  const selectedWorkflow = computed<null | WorkflowSchema>(() => {
    if (selectedWorkflowFilter.value === 'all') return null;
    return (
      workflows.value.find((w) => w.id === selectedWorkflowFilter.value) ?? null
    );
  });

  function workflowSourceForSuite(
    suite: string,
  ): null | { job: WorkflowJobSchema; workflow: WorkflowSchema } {
    for (const workflow of workflows.value) {
      const job = workflow.jobs.find((j) => j.localSuite === suite);
      if (job) return { job, workflow };
    }
    return null;
  }

  async function fetchLogs(silent = false, includeContent = true) {
    lastIncludeContent = includeContent;
    if (!silent) loading.value = true;
    errorMessage.value = null;
    try {
      const payload = await api.fetchCiLogs(includeContent);
      logsDir.value = payload.logsDir;
      runnerAvailable.value = Boolean(payload.runnerAvailable);
      runningSuites.value = payload.runningSuites ?? [];
      runningRunIds.value = payload.runningRunIds ?? [];
      rawRunsHistory.value = payload.runsHistory ?? [];
      workflows.value = payload.workflows ?? [];
      rawFiles.value = payload.files;
      rawCache.value = payload.cache;
      rawRuns.value =
        rawRunsHistory.value.length === 0 ? parseCiLogsResponse(payload) : [];
      baseRunRecords.value = parseWorkflowRunRecords(payload);

      const runningRunId =
        payload.runningRunIds?.[0] ??
        rawRunsHistory.value.find((entry) => entry.status === 'running')?.runId;
      if (runningRunId && processStream.activeRunId.value !== runningRunId) {
        void processStream.attachRun(runningRunId);
      }

      if (followRunningSuite.value) {
        const runningRun = runs.value.find((r) => r.status === 'running');
        if (runningRun) {
          selectedSuite.value = runningRun.suite;
        }
      }
      if (
        runningSuites.value.length === 0 &&
        runningRunIds.value.length === 0 &&
        !processStream.isStreaming.value
      ) {
        runStartedAt.value = null;
        followRunningSuite.value = false;
        setAutoSync(false);
      } else {
        if (runStartedAt.value === null) runStartedAt.value = Date.now();
        setAutoSync(true);
      }
      pickDefaultSuite(runs.value);
      lastFetchedAt.value = new Date().toISOString();
    } catch (error) {
      if (silent || isNetworkUnreachableError(error)) {
        setAutoSync(false);
        return;
      }
      errorMessage.value =
        error instanceof Error ? error.message : 'Failed to load local CI logs';
    } finally {
      loading.value = false;
    }
  }

  async function fetchRunDetail(runId: string): Promise<void> {
    if (!runId) return;
    loading.value = true;
    try {
      if (workflows.value.length === 0) {
        await fetchLogs(true, false);
      }
      const item = await api.fetchCiRunById(runId);
      const nextHistory = [...rawRunsHistory.value];
      const histIdx = nextHistory.findIndex((h) => h.runId === item.runId);
      if (histIdx === -1) nextHistory.unshift(item);
      else nextHistory[histIdx] = item;
      rawRunsHistory.value = nextHistory;

      const parsed = parseSingleWorkflowRunRecord(item, {
        cache: rawCache.value,
        liveStreamRunId: processStream.activeRunId.value,
        liveStreamText: processStream.isStreaming.value
          ? processStream.fullText.value
          : '',
        runningIds: new Set(runningRunIds.value),
        runningSuites: new Set(runningSuites.value),
      });
      const nextRecords = [...baseRunRecords.value];
      const recIdx = nextRecords.findIndex((r) => r.runId === parsed.runId);
      if (recIdx === -1) nextRecords.unshift(parsed);
      else nextRecords[recIdx] = parsed;
      baseRunRecords.value = nextRecords;
      if (item.status === 'running') {
        void processStream.attachRun(item.runId);
      }
    } catch (error) {
      if (!isNetworkUnreachableError(error)) {
        errorMessage.value =
          error instanceof Error ? error.message : 'Failed to load run detail';
      }
    } finally {
      loading.value = false;
    }
  }

  function selectSuite(suite: string) {
    followRunningSuite.value = false;
    selectedSuite.value = suite;
    selectedStep.value = ALL_FILTER_VALUE;
    scopeFilter.value = ALL_FILTER_VALUE;
  }

  function selectWorkflowFilter(workflowId: string) {
    selectedWorkflowFilter.value = workflowId || 'all';
  }

  function resetFilters() {
    selectedStep.value = ALL_FILTER_VALUE;
    scopeFilter.value = ALL_FILTER_VALUE;
    severityFilter.value = 'all';
    searchQuery.value = '';
    regexEnabled.value = false;
    hideNoise.value = false;
  }

  const isRunning = computed(
    () =>
      runningSuites.value.length > 0 ||
      runningRunIds.value.length > 0 ||
      processStream.isStreaming.value,
  );
  const canStopActiveRun = computed(() =>
    Boolean(
      runningRunIds.value.length > 0 ||
      (processStream.activeRunId.value && processStream.isStreaming.value),
    ),
  );

  async function runWorkflow(
    payload: CiRunPayload | CiSuiteTarget = targetSuite.value,
  ): Promise<null | string> {
    startingRun.value = true;
    errorMessage.value = null;
    try {
      const triggered = await api.triggerCiRun(payload);
      runningSuites.value = [triggered.suite];
      if (triggered.runId) runningRunIds.value = [triggered.runId];
      runStartedAt.value = Date.now();
      followRunningSuite.value = true;
      setAutoSync(true);
      if (triggered.runId) {
        void processStream.attachRun(triggered.runId);
      }
      await fetchLogs(true);
      if (followUpTimer) clearTimeout(followUpTimer);
      followUpTimer = setTimeout(() => {
        followUpTimer = null;
        void fetchLogs(true);
      }, 300);
      return triggered.runId ?? '';
    } catch (error) {
      errorMessage.value =
        error instanceof Error ? error.message : 'Failed to start local CI run';
      return null;
    } finally {
      startingRun.value = false;
    }
  }

  async function runCi(suite: CiSuiteTarget = targetSuite.value) {
    const runId = await runWorkflow(suite);
    return Boolean(runId !== null);
  }

  async function stopActiveRun(targetRunId?: string) {
    const id =
      targetRunId ?? processStream.activeRunId.value ?? runningRunIds.value[0];
    if (!id) return false;
    try {
      await processStream.stopProcess(id);
      runningSuites.value = [];
      runningRunIds.value = [];
      runStartedAt.value = null;
      followRunningSuite.value = false;
      setAutoSync(false);
      await fetchLogs(true);
      setTimeout(() => {
        void fetchLogs(true);
      }, 300);
      return true;
    } catch (error) {
      errorMessage.value =
        error instanceof Error ? error.message : 'Failed to stop local CI run';
      return false;
    }
  }

  async function deleteRun(runId: string): Promise<boolean> {
    errorMessage.value = null;
    try {
      await api.deleteCiLog(runId);
      rawRunsHistory.value = rawRunsHistory.value.filter(
        (entry) => entry.runId !== runId,
      );
      rawFiles.value = rawFiles.value.filter((f) => f.suite !== runId);
      await fetchLogs(true);
      return true;
    } catch (error) {
      errorMessage.value =
        error instanceof Error
          ? error.message
          : 'Failed to delete workflow log';
      return false;
    }
  }

  async function clearAllRuns(): Promise<boolean> {
    errorMessage.value = null;
    try {
      await api.clearCiLogs();
      rawRunsHistory.value = [];
      rawFiles.value = [];
      rawRuns.value = [];
      await fetchLogs(true);
      return true;
    } catch (error) {
      errorMessage.value =
        error instanceof Error
          ? error.message
          : 'Failed to clear workflow logs';
      return false;
    }
  }

  function disposeStream() {
    setAutoSync(false);
    if (followUpTimer) {
      clearTimeout(followUpTimer);
      followUpTimer = null;
    }
    processStream.disconnect();
  }

  return {
    activeRun,
    availableScopes,
    canStopActiveRun,
    clearAllRuns,
    deleteRun,
    disposeStream,
    error: errorMessage,
    fetchLogs,
    fetchRunDetail,
    filteredRunRecords,
    filteredSteps,
    filterRunSteps,
    hideNoise,
    isRunning,
    lastFetchedAt,
    loading,
    logsDir,
    regexEnabled,
    resetFilters,
    runById,
    runCi,
    runRecords,
    runStartedAt,
    runnerAvailable,
    runningRunIds,
    runningSuites,
    runs,
    runWorkflow,
    scopeFilter,
    scopesForRun,
    searchError: computed(() => searchState.value.error),
    searchMatcher: computed(() => searchState.value.matcher),
    searchQuery,
    selectedStep,
    selectedSuite,
    selectedWorkflow,
    selectedWorkflowFilter,
    selectSuite,
    selectWorkflowFilter,
    severityFilter,
    startingRun,
    stopActiveRun,
    streamLines: processStream.lines,
    targetSuite,
    totalMatchedLines,
    verificationWorkflows,
    workflowById,
    workflows,
    workflowSourceForSuite,
  };
});

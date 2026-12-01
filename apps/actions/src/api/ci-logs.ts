import type { KernelApiContext } from '@operon/kernel';

export interface CiCacheEntry {
  at: string;
  hash: string;
}

export interface CiLogFileEntry {
  content: string;
  name: string;
  sizeBytes: number;
  suite: string;
  updatedAt: string;
}

export type CiSuiteTarget = 'all' | 'console' | 'core' | 'docker' | 'glossary';

export type WorkflowCategory = 'ci' | 'deploy' | 'preview' | 'release';
export type WorkflowStepKind = 'run' | 'uses';

export interface WorkflowStepSchema {
  id: string;
  kind: WorkflowStepKind;
  localRunnable: boolean;
  name: string;
  run: null | string;
  skipReason: null | string;
  uses: null | string;
  workingDirectory: null | string;
}

export interface WorkflowJobSchema {
  id: string;
  localSuite: null | string;
  name: string;
  needs: string[];
  runsOn: string;
  steps: WorkflowStepSchema[];
  workingDirectory: null | string;
}

export interface WorkflowSchema {
  category: WorkflowCategory;
  file: string;
  id: string;
  jobs: WorkflowJobSchema[];
  name: string;
  triggers: string[];
}

export interface CiRunHistoryItem {
  content: string;
  durationSeconds: null | number;
  errorCount?: number;
  finishedAt: null | string;
  gitRef: string;
  jobId: null | string;
  jobsCount?: number;
  logFile: string;
  runId: string;
  runNumber: number;
  startedAt: string;
  status: string;
  target: string;
  title: string;
  warnCount?: number;
  workflowId: null | string;
}

export interface CiRunPayload {
  jobId?: string;
  suite?: CiSuiteTarget;
  workflowId?: string;
}

export interface CiLogsApiResponse {
  cache: Record<string, CiCacheEntry>;
  files: CiLogFileEntry[];
  logsDir: null | string;
  runnerAvailable?: boolean;
  runningRunIds?: string[];
  runningSuites?: string[];
  runsHistory?: CiRunHistoryItem[];
  workflows?: WorkflowSchema[];
}

export interface CiRunTriggerResponse {
  runId?: string;
  started: boolean;
  suite: string;
}

export function createCiLogsApi(api: KernelApiContext) {
  return {
    clearCiLogs: () =>
      api.localDaemonFetch<{ deleted: number }>('/api/v1/system/ci-logs', {
        method: 'DELETE',
      }),
    deleteCiLog: (runId: string) =>
      api.localDaemonFetch<{ deleted: number }>(
        `/api/v1/system/ci-logs/${encodeURIComponent(runId)}`,
        { method: 'DELETE' },
      ),
    fetchCiLogs: (includeContent = true) =>
      api.localDaemonFetch<CiLogsApiResponse>(
        includeContent
          ? '/api/v1/system/ci-logs'
          : '/api/v1/system/ci-logs?includeContent=false',
      ),
    fetchCiRunById: (runId: string) =>
      api.localDaemonFetch<CiRunHistoryItem>(
        `/api/v1/system/ci-logs/${encodeURIComponent(runId)}`,
      ),
    triggerCiRun: (payload: CiRunPayload | CiSuiteTarget) => {
      const body = typeof payload === 'string' ? { suite: payload } : payload;
      return api.localDaemonFetch<CiRunTriggerResponse>(
        '/api/v1/system/ci-run',
        {
          body: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      );
    },
  };
}

import type { components, operations, paths } from './openapi';

export type { components, operations, paths } from './openapi';

// Health & System
export type HealthResponse = components['schemas']['HealthResponse'];
export type SystemResponse = components['schemas']['SystemResponse'];
export type SystemMetricsResponse =
  components['schemas']['SystemMetricsResponse'];
export type DesktopAuthCallbackResponse =
  components['schemas']['DesktopAuthCallbackResponse'];

// Workspaces
export type WorkspaceInfo = components['schemas']['WorkspaceInfo'];
export type WorkspaceListResponse =
  components['schemas']['WorkspaceListResponse'];
export type SwitchWorkspaceResponse =
  components['schemas']['SwitchWorkspaceResponse'];

// Browsers & Drivers & Cookies & Proxies
export type FingerprintConfig = components['schemas']['FingerprintConfig'];
export type BrowserPresetItem = components['schemas']['BrowserPresetItem'];
export type BrowserResponse = components['schemas']['BrowserResponse'];
export type CreateBrowserRequest =
  components['schemas']['CreateBrowserRequest'];
export type CreateBrowserResponse =
  components['schemas']['CreateBrowserResponse'];
export type PatchBrowserRequest = components['schemas']['PatchBrowserRequest'];
export type DeleteBrowserResponse =
  components['schemas']['DeleteBrowserResponse'];
export type StartBrowserSessionRequest =
  components['schemas']['StartBrowserSessionRequest'];
export type StartBrowserSessionResponse =
  components['schemas']['StartBrowserSessionResponse'];
export type StopBrowserResponse = components['schemas']['StopBrowserResponse'];
export type CloneBrowserRequest = components['schemas']['CloneBrowserRequest'];
export type MoveBrowserRequest = components['schemas']['MoveBrowserRequest'];
export type BatchDeleteFailure = components['schemas']['BatchDeleteFailure'];
export type BatchDeleteBrowsersRequest =
  components['schemas']['BatchDeleteBrowsersRequest'];
export type BatchDeleteBrowsersResponse =
  components['schemas']['BatchDeleteBrowsersResponse'];
export type CsvImportError = components['schemas']['CsvImportError'];
export type ImportCsvPayload = components['schemas']['ImportCsvPayload'];
export type ImportCsvResponse = components['schemas']['ImportCsvResponse'];
export type PortableCookie = components['schemas']['PortableCookie'];
export type ExportCookiesResponse =
  components['schemas']['ExportCookiesResponse'];
export type ImportCookiesRequest =
  components['schemas']['ImportCookiesRequest'];
export type ImportCookiesResponse =
  components['schemas']['ImportCookiesResponse'];
export type InspectBrowserRequest =
  components['schemas']['InspectBrowserRequest'];
export type SyncBrowserRequest = components['schemas']['SyncBrowserRequest'];
export type SyncBrowserResponse = components['schemas']['SyncBrowserResponse'];
export type UpdateExtensionsRequest =
  components['schemas']['UpdateExtensionsRequest'];
export type SetDefaultBrowserResponse =
  components['schemas']['SetDefaultBrowserResponse'];
export type UnbindBrowserResponse =
  components['schemas']['UnbindBrowserResponse'];
export type DriverReleaseItem = components['schemas']['DriverReleaseItem'];
export type ListDriversResponse = components['schemas']['ListDriversResponse'];
export type DriverActionResponse =
  components['schemas']['DriverActionResponse'];
export type ProbeProxyRequest = components['schemas']['ProbeProxyRequest'];
export type ProbeProxyResponse = components['schemas']['ProbeProxyResponse'];

export type ListBrowsersQuery =
  operations['get_browsers']['parameters']['query'];
export type ListTrashBrowsersQuery =
  paths['/api/v1/browsers/trash']['get']['parameters']['query'];

// Proxy Pool
export type ProxyResponse = components['schemas']['ProxyResponse'];
export type CreateProxyRequest = components['schemas']['CreateProxyRequest'];
export type PatchProxyRequest = components['schemas']['PatchProxyRequest'];
export type BatchImportProxiesRequest =
  components['schemas']['BatchImportProxiesRequest'];
export type BatchImportProxiesResponse =
  components['schemas']['BatchImportProxiesResponse'];
export type ListProxiesQuery =
  paths['/api/v1/proxies']['get']['parameters']['query'];

// Tasks
export type TaskRecord = components['schemas']['TaskRecord'];
export type CreateTaskRequest = components['schemas']['CreateTaskRequest'];
export type PatchTaskRequest = components['schemas']['PatchTaskRequest'];
export type BulkUpdateTasksRequest =
  components['schemas']['BulkUpdateTasksRequest'];
export type BatchDeleteTasksRequest =
  components['schemas']['BatchDeleteTasksRequest'];
export type TaskMutationCountResponse =
  components['schemas']['TaskMutationCountResponse'];

// CI Logs (OpenAPI base + live daemon extensions omitted from crates/cli/openapi.json)
export type CiCacheEntry = components['schemas']['CiCacheEntry'];
export type CiLogFileEntry = components['schemas']['CiLogFileEntry'];
export type CiLogsResponse = components['schemas']['CiLogsResponse'];
export type CiRunRequest = components['schemas']['CiRunRequest'];
export type CiRunResponse = components['schemas']['CiRunResponse'];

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

export interface CiDeleteResponse {
  deleted: number;
}

/** Mirrors `crates/cli/src/core/process/mod.rs::ProcessStatus` (not yet emitted in openapi.json). */
export type ProcessStatus = 'cancelled' | 'failed' | 'running' | 'succeeded';

export type ProcessOutputStream = 'stderr' | 'stdout' | 'system';

/** Mirrors `crates/cli/src/core/process/mod.rs::OutputLine`. */
export interface ProcessOutputLine {
  seq: number;
  stream: ProcessOutputStream;
  text: string;
  ts: string;
}

/** Mirrors `crates/cli/src/core/process/mod.rs::ProcessSummary`. */
export interface ProcessSummary {
  command: string;
  exitCode: null | number;
  finishedAt: null | string;
  kind: string;
  label: string;
  latestSeq: number;
  lineCount: number;
  pid?: null | number;
  runId: string;
  startedAt: string;
  status: ProcessStatus;
}

/** Mirrors `crates/cli/src/api/handlers/system/processes.rs::ProcessOutputPage`. */
export interface ProcessOutputPage {
  lines: ProcessOutputLine[];
  nextSeq: number;
  summary: ProcessSummary;
  truncated: boolean;
}

export type OperonSseStatus = 'closed' | 'connecting' | 'error' | 'open';

export interface OperonEvent {
  [key: string]: unknown;
  type: string;
}

import type { components, operations, paths } from './openapi';

export type { components, operations, paths } from './openapi';

// Health & System
export type HealthResponse = components['schemas']['HealthResponse'];
export type SystemResponse = components['schemas']['SystemResponse'];
export type SystemMetricsResponse =
  components['schemas']['SystemMetricsResponse'];
export type MachineInfo = components['schemas']['MachineInfo'];
export type RunnerIdentityResponse =
  components['schemas']['RunnerIdentityResponse'];
export type SeedSummary = components['schemas']['SeedSummary'];
export type ResetDbRequest = components['schemas']['ResetDbRequest'];
export type ResetDbResponse = components['schemas']['ResetDbResponse'];
export type DesktopAuthStartResponse =
  components['schemas']['DesktopAuthStartResponse'];
export type DesktopAuthCallbackParams =
  components['schemas']['DesktopAuthCallbackParams'];
export type DesktopAuthCallbackResponse =
  components['schemas']['DesktopAuthCallbackResponse'];
export type DesktopAuthCallbackQuery =
  paths['/api/v1/auth/callback']['get']['parameters']['query'];

// Cloud Auth
export type CloudLoginRequest = components['schemas']['CloudLoginRequest'];
export type CloudLoginResponse = components['schemas']['CloudLoginResponse'];
export type CloudLogoutResponse = components['schemas']['CloudLogoutResponse'];
export type CloudStatusResponse = components['schemas']['CloudStatusResponse'];
export type CloudSyncResponse = components['schemas']['CloudSyncResponse'];

// Settings
export type AppSettings = components['schemas']['AppSettings'];
export type UpdateAppSettingsRequest =
  components['schemas']['UpdateAppSettingsRequest'];
export type BrowserSettings = components['schemas']['BrowserSettings'];
export type UpdateBrowserSettingsRequest =
  components['schemas']['UpdateBrowserSettingsRequest'];
export type DisplaySettings = components['schemas']['DisplaySettings'];
export type UpdateDisplaySettingsRequest =
  components['schemas']['UpdateDisplaySettingsRequest'];
export type GridBehavior = components['schemas']['GridBehavior'];
export type UpdateGridBehaviorRequest =
  components['schemas']['UpdateGridBehaviorRequest'];
export type GridMatrix = components['schemas']['GridMatrix'];
export type UpdateGridMatrixRequest =
  components['schemas']['UpdateGridMatrixRequest'];
export type GridSettings = components['schemas']['GridSettings'];
export type UpdateGridSettingsRequest =
  components['schemas']['UpdateGridSettingsRequest'];
export type RunnerSettings = components['schemas']['RunnerSettings'];
export type UpdateRunnerSettingsRequest =
  components['schemas']['UpdateRunnerSettingsRequest'];

// Secrets & Credentials
export type SecretStoreStatus = components['schemas']['SecretStoreStatus'];
export type SecretRow = components['schemas']['SecretRow'];
export type CredentialList = components['schemas']['CredentialList'];
export type SetSecretRequest = components['schemas']['SetSecretRequest'];
export type SecretOpResult = components['schemas']['SecretOpResult'];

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
export type UpdateBrowserRequest =
  components['schemas']['UpdateBrowserRequest'];
export type UpdateBrowserResponse =
  components['schemas']['UpdateBrowserResponse'];
export type PatchBrowserRequest = components['schemas']['PatchBrowserRequest'];
export type DeleteBrowserResponse =
  components['schemas']['DeleteBrowserResponse'];
export type SideloadExtensionPayload =
  components['schemas']['SideloadExtensionPayload'];
export type SideloadExtensionResponse =
  components['schemas']['SideloadExtensionResponse'];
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

// CI Logs & Workflows (generated directly from crates/cli/openapi.json)
export type CiCacheEntry = components['schemas']['CiCacheEntry'];
export type CiLogFileEntry = components['schemas']['CiLogFileEntry'];
export type CiLogsResponse = components['schemas']['CiLogsResponse'];
export type CiRunRequest = components['schemas']['CiRunRequest'];
export type CiRunResponse = components['schemas']['CiRunResponse'];
export type CiRunHistoryItem = components['schemas']['CiRunHistoryEntry'];
export type CiDeleteResponse = components['schemas']['CiLogsDeleteResponse'];
export type WorkflowCategory = components['schemas']['WorkflowCategory'];
export type WorkflowStepKind = components['schemas']['WorkflowStepKind'];
export type WorkflowStepSchema = components['schemas']['WorkflowStepSchema'];
export type WorkflowJobSchema = components['schemas']['WorkflowJobSchema'];
export type WorkflowSchema = components['schemas']['WorkflowSchema'];

export type CiSuiteTarget = 'all' | 'console' | 'core' | 'docker' | 'glossary';

export type CiRunPayload = CiRunRequest;

export type CiLogsApiResponse = Omit<
  CiLogsResponse,
  'runnerAvailable' | 'runningSuites'
> & {
  runnerAvailable?: boolean;
  runningSuites?: string[];
};

export type CiRunTriggerResponse = CiRunResponse;

// Processes (generated directly from crates/cli/openapi.json)
export type ProcessStatus = components['schemas']['ProcessStatus'];
export type ProcessOutputStream = components['schemas']['OutputStream'];
export type ProcessOutputLine = components['schemas']['OutputLine'];
export type ProcessSummary = components['schemas']['ProcessSummary'];
export type ProcessOutputPage = components['schemas']['ProcessOutputPage'];

// SSE
export type OperonSseStatus = 'closed' | 'connecting' | 'error' | 'open';

export interface OperonEvent {
  [key: string]: unknown;
  type: string;
}

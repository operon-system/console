import type { components, operations, paths } from './openapi';

export type { components, operations, paths } from './openapi';

// Health & System
export type HealthResponse = components['schemas']['HealthResponse'];
export type SystemResponse = components['schemas']['SystemResponse'];
export type SystemMetricsResponse =
  components['schemas']['SystemMetricsResponse'];
export type DisplayRect = components['schemas']['DisplayRect'];
export type DisplayMonitorInfo = components['schemas']['DisplayMonitorInfo'];
export type SystemMonitorsResponse =
  components['schemas']['SystemMonitorsResponse'];
export type MachineInfo = components['schemas']['MachineInfo'];
export type RunnerIdentityResponse =
  components['schemas']['RunnerIdentityResponse'];

// Browsers Settings
export type BrowsersSettings = components['schemas']['BrowsersSettings'];
export type UpdateBrowsersSettingsRequest =
  components['schemas']['UpdateBrowsersSettingsRequest'];
export type EngineSettings = components['schemas']['EngineSettings'];
export type UpdateEngineSettingsRequest =
  components['schemas']['UpdateEngineSettingsRequest'];
export type ResourceSettings = components['schemas']['ResourceSettings'];
export type UpdateResourceSettingsRequest =
  components['schemas']['UpdateResourceSettingsRequest'];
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
export type OptimizationSettings =
  components['schemas']['OptimizationSettings'];
export type UpdateOptimizationSettingsRequest =
  components['schemas']['UpdateOptimizationSettingsRequest'];
export type NetworkSettings = components['schemas']['NetworkSettings'];
export type UpdateNetworkSettingsRequest =
  components['schemas']['UpdateNetworkSettingsRequest'];
export type LifecycleSettings = components['schemas']['LifecycleSettings'];
export type UpdateLifecycleSettingsRequest =
  components['schemas']['UpdateLifecycleSettingsRequest'];

// Access Tokens
export type AccessTokenRecord = components['schemas']['AccessTokenRecord'];
export type AccessTokenListResponse =
  components['schemas']['AccessTokenListResponse'];
export type CreateAccessTokenRequest =
  components['schemas']['CreateAccessTokenRequest'];
export type CreateAccessTokenResponse =
  components['schemas']['CreateAccessTokenResponse'];
export type DeleteAccessTokenResponse =
  components['schemas']['DeleteAccessTokenResponse'];

// Secrets & Credentials
export type SecretStoreStatus = components['schemas']['SecretStoreStatus'];
export type SecretRow = components['schemas']['SecretRow'];
export type CredentialList = components['schemas']['CredentialList'];
export type SetSecretRequest = components['schemas']['SetSecretRequest'];
export type SecretOpResult = components['schemas']['SecretOpResult'];

// Browsers & Drivers & Cookies & Proxies
export type FingerprintConfig = components['schemas']['FingerprintConfig'];
export type BrowserPresetItem = components['schemas']['BrowserPresetItem'];
export type BrowserActivityLog = components['schemas']['BrowserActivityLog'];
export type BrowserActivityListResponse =
  components['schemas']['BrowserActivityListResponse'];
export type ClearBrowserActivityResponse =
  components['schemas']['ClearBrowserActivityResponse'];
export type BrowserResponse = components['schemas']['BrowserResponse'];
export type CreateBrowserRequest =
  components['schemas']['CreateBrowserRequest'];
export type CreateBrowserResponse =
  components['schemas']['CreateBrowserResponse'];
export type BatchCreateBrowsersRequest =
  components['schemas']['BatchCreateBrowsersRequest'];
export type BatchCreateBrowsersResponse =
  components['schemas']['BatchCreateBrowsersResponse'];
export type BatchLiveCheckRequest =
  components['schemas']['BatchLiveCheckRequest'];
export type LiveCheckPreset = components['schemas']['LiveCheckPreset'];
export type LiveCheckRequest = components['schemas']['LiveCheckRequest'];
export type ProfileLiveCheckResult =
  components['schemas']['ProfileLiveCheckResult'];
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
export type FocusBrowserResponse =
  components['schemas']['FocusBrowserResponse'];
export type BrowserTabItem = components['schemas']['BrowserTabItem'];
export type BrowserTabsResponse = components['schemas']['BrowserTabsResponse'];
export type BrowserTabActionRequest =
  components['schemas']['BrowserTabActionRequest'];
export type BrowserTabActionResponse =
  components['schemas']['BrowserTabActionResponse'];
export type BatchNavigateBrowsersRequest =
  components['schemas']['BatchNavigateBrowsersRequest'];
export type BatchNavigateItemResult =
  components['schemas']['BatchNavigateItemResult'];
export type BatchNavigateBrowsersResponse =
  components['schemas']['BatchNavigateBrowsersResponse'];
export type BrowserScreenshotResponse =
  components['schemas']['BrowserScreenshotResponse'];
export type ClearBrowserStorageRequest =
  components['schemas']['ClearBrowserStorageRequest'];
export type ClearBrowserStorageResponse =
  components['schemas']['ClearBrowserStorageResponse'];
export type EvaluateBrowserScriptRequest =
  components['schemas']['EvaluateBrowserScriptRequest'];
export type EvaluateBrowserScriptResponse =
  components['schemas']['EvaluateBrowserScriptResponse'];
export type BrowserSyncOptionsDto =
  components['schemas']['BrowserSyncOptionsDto'];
export type StartBrowserSyncRequest =
  components['schemas']['StartBrowserSyncRequest'];
export type BrowserSyncStatusResponse =
  components['schemas']['BrowserSyncStatusResponse'];
export type GridWorkArea = components['schemas']['GridWorkArea'];
export type TileBrowserWindowsRequest =
  components['schemas']['TileBrowserWindowsRequest'];
export type TileBrowserWindowsResponse =
  components['schemas']['TileBrowserWindowsResponse'];
export type StopBrowserResponse = components['schemas']['StopBrowserResponse'];
export type CloneBrowserRequest = components['schemas']['CloneBrowserRequest'];
export type MoveBrowserRequest = components['schemas']['MoveBrowserRequest'];
export type BatchDeleteFailure = components['schemas']['BatchDeleteFailure'];
export type BatchDeleteBrowsersRequest =
  components['schemas']['BatchDeleteBrowsersRequest'];
export type BatchDeleteBrowsersResponse =
  components['schemas']['BatchDeleteBrowsersResponse'];
export type BatchTagsMode = components['schemas']['BatchTagsMode'];
export type BatchPatchBrowsersRequest =
  components['schemas']['BatchPatchBrowsersRequest'];
export type BatchPatchBrowsersResponse =
  components['schemas']['BatchPatchBrowsersResponse'];
export type BatchDeleteBrowserActivityRequest =
  components['schemas']['BatchDeleteBrowserActivityRequest'];
export type ListWorkspaceBrowserActivityQuery =
  operations['list_workspace_browser_activity']['parameters']['query'];
export type ClearWorkspaceBrowserActivityQuery =
  operations['clear_workspace_browser_activity']['parameters']['query'];
export type CsvImportError = components['schemas']['CsvImportError'];
export type ImportCsvPayload = components['schemas']['ImportCsvPayload'];
export type ImportCsvResponse = components['schemas']['ImportCsvResponse'];
export type PortableCookie = components['schemas']['PortableCookie'];
export type ExportBundleResponse =
  components['schemas']['ExportBundleResponse'];
export type ImportBundleRequest = components['schemas']['ImportBundleRequest'];
export type ImportBundleResponse =
  components['schemas']['ImportBundleResponse'];
export type ExportCookiesResponse =
  components['schemas']['ExportCookiesResponse'];
export type ImportCookiesRequest =
  components['schemas']['ImportCookiesRequest'];
export type ImportCookiesResponse =
  components['schemas']['ImportCookiesResponse'];
export type InspectBrowserRequest =
  components['schemas']['InspectBrowserRequest'];
export type StealthAuditCheckDto =
  components['schemas']['StealthAuditCheckDto'];
export type StealthAuditResponse =
  components['schemas']['StealthAuditResponse'];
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
export type DriverSchemaWidget = components['schemas']['DriverSchemaWidget'];
export type DriverFieldStorage = components['schemas']['DriverFieldStorage'];
export type DriverFieldOption = components['schemas']['DriverFieldOption'];
export type DriverSchemaField = components['schemas']['DriverSchemaField'];
export type DriverCapabilitySchema =
  components['schemas']['DriverCapabilitySchema'];
export type DriverSchemaRegistryResponse =
  components['schemas']['DriverSchemaRegistryResponse'];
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

// Workspaces
export type WorkspaceRecord = components['schemas']['WorkspaceRecord'];
export type WorkspaceListResponse =
  components['schemas']['WorkspaceListResponse'];
export type CreateWorkspaceRequest =
  components['schemas']['CreateWorkspaceRequest'];
export type UpdateWorkspaceRequest =
  components['schemas']['UpdateWorkspaceRequest'];
export type SwitchWorkspaceRequest =
  components['schemas']['SwitchWorkspaceRequest'];
export type SwitchWorkspaceResponse =
  components['schemas']['SwitchWorkspaceResponse'];
export type DeleteWorkspaceResponse =
  components['schemas']['DeleteWorkspaceResponse'];
export type MigrateWorkspacesRequest =
  components['schemas']['MigrateWorkspacesRequest'];
export type AutoDetectBrowsersRequest =
  components['schemas']['AutoDetectBrowsersRequest'];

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

// Persistent SQLite Storage (Operator Profile, Notifications, AI Chat)
export type OperatorProfileRecord =
  components['schemas']['OperatorProfileRecord'];
export type UpdateOperatorProfileRequest =
  components['schemas']['UpdateOperatorProfileRequest'];
export type StoredNotification = components['schemas']['StoredNotification'];
export type NotificationsStateResponse =
  components['schemas']['NotificationsStateResponse'];
export type MarkNotificationsReadRequest =
  components['schemas']['MarkNotificationsReadRequest'];
export type BatchDeleteNotificationsRequest =
  components['schemas']['BatchDeleteNotificationsRequest'];
export type SetNotificationsDndRequest =
  components['schemas']['SetNotificationsDndRequest'];
export type StoredChatThreadSummary =
  components['schemas']['StoredChatThreadSummary'];
export type ChatEngineSettingsRecord =
  components['schemas']['ChatEngineSettingsRecord'];
export type ChatWorkspaceStateResponse =
  components['schemas']['ChatWorkspaceStateResponse'];
export type UpdateChatWorkspaceRequest =
  components['schemas']['UpdateChatWorkspaceRequest'];
export type SaveChatThreadStateRequest =
  components['schemas']['SaveChatThreadStateRequest'];
export type ChatThreadStateResponse =
  components['schemas']['ChatThreadStateResponse'];
export type AddChatCheckpointRequest =
  components['schemas']['AddChatCheckpointRequest'];
export type ChatCheckpointsResponse =
  components['schemas']['ChatCheckpointsResponse'];
export type ChatRecallMatch = components['schemas']['ChatRecallMatch'];
export type ChatRecallResponse = components['schemas']['ChatRecallResponse'];

// Workspace Skills & Bounded Memory (SPEC-0205, SPEC-0206)
export type SkillSummary = components['schemas']['SkillSummary'];
export type SkillRecord = components['schemas']['SkillRecord'];
export type SkillListResponse = components['schemas']['SkillListResponse'];
export type SaveSkillRequest = components['schemas']['SaveSkillRequest'];
export type UpdateSkillRequest = components['schemas']['UpdateSkillRequest'];
export type WorkspaceMemoryRecord =
  components['schemas']['WorkspaceMemoryRecord'];
export type WorkspaceMemoryListResponse =
  components['schemas']['WorkspaceMemoryListResponse'];
export type CreateWorkspaceMemoryRequest =
  components['schemas']['CreateWorkspaceMemoryRequest'];
export type UpdateWorkspaceMemoryRequest =
  components['schemas']['UpdateWorkspaceMemoryRequest'];

export interface ListSkillsQuery {
  enabledOnly?: boolean;
  q?: string;
  workspaceId?: string;
}

export interface GetSkillQuery {
  trackUsage?: boolean;
  workspaceId?: string;
}

export interface RecallChatQuery {
  limit?: number;
  q: string;
  workspaceId?: string;
}

// Hybrid Action-Block Workflows (SPEC-0305)
export type ActionStepKind = components['schemas']['ActionStepKind'];
export type ActionStep = components['schemas']['ActionStep'];
export type ActionParamField = components['schemas']['ActionParamField'];
export type ActionBlockDto = components['schemas']['ActionBlockDto'];
export type UpsertActionBlockRequest =
  components['schemas']['UpsertActionBlockRequest'];
export type ActionBlockListResponse =
  components['schemas']['ActionBlockListResponse'];
export type PromptDraftRequest = components['schemas']['PromptDraftRequest'];
export type PromptDraftResponse = components['schemas']['PromptDraftResponse'];
export type StartRecordingRequest =
  components['schemas']['StartRecordingRequest'];
export type StopRecordingRequest =
  components['schemas']['StopRecordingRequest'];
export type RecordedEventDto = components['schemas']['RecordedEventDto'];
export type RecordingSessionResponse =
  components['schemas']['RecordingSessionResponse'];
export type WorkflowStage = components['schemas']['WorkflowStage'];
export type WorkflowDefinitionDto =
  components['schemas']['WorkflowDefinitionDto'];
export type UpsertWorkflowRequest =
  components['schemas']['UpsertWorkflowRequest'];
export type WorkflowListResponse =
  components['schemas']['WorkflowListResponse'];
export type RunWorkflowRequest = components['schemas']['RunWorkflowRequest'];
export type RunWorkflowResponse = components['schemas']['RunWorkflowResponse'];
export type PendingGateInfo = components['schemas']['PendingGateInfo'];
export type AutomationRunLogDto = components['schemas']['AutomationRunLogDto'];
export type AutomationRunDto = components['schemas']['AutomationRunDto'];
export type AutomationRunListResponse =
  components['schemas']['AutomationRunListResponse'];
export type ApproveRunRequest = components['schemas']['ApproveRunRequest'];
export type SelfHealRequest = components['schemas']['SelfHealRequest'];

// Offline-first Quiz & Spaced Practice
export interface QuizQuestionRecord {
  correctIndices: number[];
  durationSeconds: number;
  explanation: string;
  id: string;
  lastReviewedAt?: null | string;
  mediaContent: string;
  mediaType: 'code' | 'image_data' | 'none' | string;
  nextReviewAt?: null | string;
  options: string[];
  orderNo: number;
  points: number;
  question: string;
  questionType: 'multi' | 'single' | 'survey' | string;
  quizId: string;
  wrongCount: number;
}

export interface QuizSummaryRecord {
  attemptCount: number;
  category: string;
  createdAt: string;
  description: string;
  difficulty: string;
  id: string;
  lastScorePct?: null | number;
  mistakesCount: number;
  questionCount: number;
  source: string;
  title: string;
  updatedAt: string;
  workspaceId: string;
}

export interface QuizDetailRecord {
  category: string;
  createdAt: string;
  description: string;
  difficulty: string;
  id: string;
  questions: QuizQuestionRecord[];
  source: string;
  title: string;
  updatedAt: string;
  workspaceId: string;
}

export interface UpsertQuizQuestionInput {
  correctIndices: number[];
  durationSeconds?: number;
  explanation?: string;
  mediaContent?: string;
  mediaType?: 'code' | 'image_data' | 'none' | string;
  options: string[];
  points?: number;
  question: string;
  questionType?: 'multi' | 'single' | 'survey' | string;
}

export interface CreateQuizRequest {
  category?: string;
  description?: string;
  difficulty?: string;
  id?: string;
  questions: UpsertQuizQuestionInput[];
  source?: string;
  title: string;
  workspaceId?: string;
}

export interface UpdateQuizRequest {
  category?: string;
  description?: string;
  difficulty?: string;
  questions?: UpsertQuizQuestionInput[];
  title?: string;
}

export interface ImportQuizRequest {
  category?: string;
  content: string;
  description?: string;
  difficulty?: string;
  format: 'csv' | 'json';
  title: string;
  workspaceId?: string;
}

export interface QuizResponseInput {
  questionId: string;
  responseMs?: number;
  selectedIndices: number[];
}

export interface SubmitQuizAttemptRequest {
  answers: QuizResponseInput[];
  durationMs?: number;
  mode?: 'review_mistakes' | 'solo';
  workspaceId?: string;
}

export interface QuizAttemptRecord {
  accuracyPct: number;
  completedAt: string;
  correctCount: number;
  durationMs: number;
  id: string;
  maxScore: number;
  mode: string;
  quizId: string;
  score: number;
  startedAt: string;
  totalQuestions: number;
  workspaceId: string;
}

export interface QuizResponseDetailRecord {
  correctIndices: number[];
  explanation: string;
  isCorrect: boolean;
  maxPoints: number;
  options: string[];
  pointsEarned: number;
  question: string;
  questionId: string;
  responseMs: number;
  selectedIndices: number[];
}

export interface QuizAttemptResultRecord {
  attempt: QuizAttemptRecord;
  responses: QuizResponseDetailRecord[];
}

export interface GenerateQuizRequest {
  baseUrl?: string;
  count?: number;
  difficulty?: string;
  language?: string;
  model?: string;
  save?: boolean;
  secretName?: string;
  topic: string;
  workspaceId?: string;
}

export interface DeleteQuizResponse {
  deleted: boolean;
  id: string;
}

// SSE
export type OperonSseStatus = 'closed' | 'connecting' | 'error' | 'open';

export interface OperonEvent {
  [key: string]: unknown;
  type: string;
}

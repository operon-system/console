import type {
  BatchCreateBrowsersRequest,
  BatchCreateBrowsersResponse,
  BatchDeleteBrowserActivityRequest,
  BatchDeleteBrowsersResponse,
  BatchDeleteFailure,
  BatchNavigateBrowsersRequest,
  BatchNavigateBrowsersResponse,
  BatchNavigateItemResult,
  BatchPatchBrowsersRequest,
  BatchPatchBrowsersResponse,
  BatchTagsMode,
  BrowserActivityListResponse,
  BrowserActivityLog,
  BrowserPresetItem,
  BrowserResponse,
  BrowserScreenshotResponse,
  BrowserSyncOptionsDto,
  BrowserSyncStatusResponse,
  BrowserTabActionRequest,
  BrowserTabActionResponse,
  BrowserTabItem,
  BrowserTabsResponse,
  ClearBrowserActivityResponse,
  ClearBrowserStorageRequest,
  ClearBrowserStorageResponse,
  ClearWorkspaceBrowserActivityQuery,
  CloneBrowserRequest,
  CreateBrowserRequest,
  CreateBrowserResponse,
  CsvImportError,
  DeleteBrowserResponse,
  DriverActionResponse,
  DriverCapabilitySchema,
  DriverFieldOption,
  DriverReleaseItem,
  DriverSchemaField,
  DriverSchemaRegistryResponse,
  DriverSchemaWidget,
  ExportBundleResponse,
  ExportCookiesResponse,
  FingerprintConfig,
  FocusBrowserResponse,
  GridWorkArea,
  ImportBundleRequest,
  ImportBundleResponse,
  ImportCookiesRequest,
  ImportCookiesResponse,
  ImportCsvResponse,
  ListDriversResponse,
  ListWorkspaceBrowserActivityQuery,
  MoveBrowserRequest,
  PatchBrowserRequest,
  PortableCookie,
  ProbeProxyRequest,
  ProbeProxyResponse,
  StartBrowserSessionRequest,
  StartBrowserSessionResponse,
  StartBrowserSyncRequest,
  StealthAuditCheckDto,
  StealthAuditResponse,
  StopBrowserResponse,
  TileBrowserWindowsRequest,
  TileBrowserWindowsResponse,
} from '@operon/sdk';

export type {
  BatchDeleteBrowserActivityRequest,
  BatchDeleteFailure,
  BatchNavigateBrowsersRequest,
  BatchNavigateBrowsersResponse,
  BatchNavigateItemResult,
  BatchTagsMode,
  BrowserActivityListResponse,
  BrowserActivityLog,
  BrowserPresetItem,
  BrowserScreenshotResponse,
  BrowserSyncOptionsDto,
  BrowserSyncStatusResponse,
  BrowserTabActionRequest,
  BrowserTabActionResponse,
  BrowserTabItem,
  BrowserTabsResponse,
  ClearBrowserActivityResponse,
  ClearBrowserStorageRequest,
  ClearBrowserStorageResponse,
  ClearWorkspaceBrowserActivityQuery,
  DriverCapabilitySchema,
  DriverFieldOption,
  DriverReleaseItem,
  DriverSchemaField,
  DriverSchemaRegistryResponse,
  DriverSchemaWidget,
  FingerprintConfig,
  GridWorkArea,
  ListWorkspaceBrowserActivityQuery,
};

export interface BrowserSessionCheckRecord {
  accountHint?: null | string;
  browserId: string;
  checkedAt: string;
  checkpointId?: null | string;
  detail?: null | string;
  domain: string;
  platformCode: string;
  status: string;
  statusCode: number;
}

export interface BrowserSessionRow extends BrowserSessionCheckRecord {
  browserName: string;
  proxy?: null | string;
  workspaceId: string;
}

export interface LiveCheckPreset {
  checkUrl: string;
  domain: string;
  id: string;
  label: string;
  requiredCookies: string[];
  shortLabel: string;
}

export interface LiveCheckRequest {
  domains?: string[];
  mode?: 'auto' | 'selected';
  offlineOnly?: boolean;
}

export interface BatchLiveCheckRequest extends LiveCheckRequest {
  concurrency?: number;
  ids: string[];
}

export interface ProfileLiveCheckResult {
  browserId: string;
  browserName: string;
  checks: BrowserSessionCheckRecord[];
}

export type BrowserProfileRecord = BrowserResponse & {
  sessionChecks?: BrowserSessionCheckRecord[];
};
export type PortableCookieRecord = PortableCookie;
export type ExportBundleResult = ExportBundleResponse;
export type ImportBundleInput = ImportBundleRequest;
export type ImportBundleResult = ImportBundleResponse;
export type ExportCookiesResult = ExportCookiesResponse;
export type ImportCookiesInput = ImportCookiesRequest;
export type ImportCookiesResult = ImportCookiesResponse;
export type BatchCreateBrowsersInput = BatchCreateBrowsersRequest;
export type BatchCreateBrowsersResult = BatchCreateBrowsersResponse;
export type CreateBrowserInput = CreateBrowserRequest;
export type CreateBrowserResult = CreateBrowserResponse;
export type PatchBrowserPatch = PatchBrowserRequest;
export type DeleteBrowserResult = DeleteBrowserResponse;
export type StartSessionInput = StartBrowserSessionRequest;
export type StartSessionResult = StartBrowserSessionResponse;
export type BrowserSyncOptions = BrowserSyncOptionsDto;
export type BrowserSyncStatus = BrowserSyncStatusResponse;
export type StartBrowserSyncInput = StartBrowserSyncRequest;
export type FocusBrowserResult = FocusBrowserResponse;
export type StealthAuditCheck = StealthAuditCheckDto;
export type StealthAuditResult = StealthAuditResponse;
export type StopSessionResult = StopBrowserResponse;
export type TileWindowsInput = TileBrowserWindowsRequest;
export type TileWindowsResult = TileBrowserWindowsResponse;
export type CloneBrowserInput = CloneBrowserRequest;
export type MoveBrowserInput = MoveBrowserRequest;
export type ProbeProxyInput = ProbeProxyRequest;
export type ProbeProxyResult = ProbeProxyResponse;
export type BatchDeleteResult = BatchDeleteBrowsersResponse;
export type BatchPatchBrowsersInput = BatchPatchBrowsersRequest;
export type BatchPatchBrowsersResult = BatchPatchBrowsersResponse;
export type ImportCsvErrorItem = CsvImportError;
export type ImportCsvResult = ImportCsvResponse;
export type ListDriversResult = ListDriversResponse;
export type DriverActionResult = DriverActionResponse;

export function isCdpSessionReady(
  profile: Pick<BrowserProfileRecord, 'debuggingPort' | 'isRunning' | 'wsUrl'>,
): boolean {
  return (
    Boolean(profile.isRunning) &&
    (Boolean(profile.debuggingPort) || Boolean(profile.wsUrl)) &&
    !profile.wsUrl?.startsWith('zero-port')
  );
}

export interface ListBrowsersParams {
  group?: string;
  hasProxy?: boolean;
  limit?: number;
  offset?: number;
  platform?: string;
  scope?: 'all' | 'workspace';
  search?: string;
  status?: 'running' | 'stopped';
  workspaceId?: string;
}

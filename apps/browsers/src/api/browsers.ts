import type {
  BatchCreateBrowsersRequest,
  BatchCreateBrowsersResponse,
  BatchDeleteBrowserActivityRequest,
  BatchDeleteBrowsersResponse,
  BatchDeleteFailure,
  BatchPatchBrowsersRequest,
  BatchPatchBrowsersResponse,
  BatchTagsMode,
  BrowserActivityListResponse,
  BrowserActivityLog,
  BrowserPresetItem,
  BrowserResponse,
  ClearBrowserActivityResponse,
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
  StealthAuditCheckDto,
  StealthAuditResponse,
  StopBrowserResponse,
  TileBrowserWindowsRequest,
  TileBrowserWindowsResponse,
} from '@operon/sdk';

export type {
  BatchDeleteBrowserActivityRequest,
  BatchDeleteFailure,
  BatchTagsMode,
  BrowserActivityListResponse,
  BrowserActivityLog,
  BrowserPresetItem,
  ClearBrowserActivityResponse,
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

export type BrowserProfileRecord = BrowserResponse;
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

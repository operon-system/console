import type {
  BatchCreateBrowsersRequest,
  BatchCreateBrowsersResponse,
  BatchDeleteBrowsersResponse,
  BatchDeleteFailure,
  BrowserActivityListResponse,
  BrowserActivityLog,
  BrowserPresetItem,
  BrowserResponse,
  ClearBrowserActivityResponse,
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
  ExportCookiesResponse,
  FingerprintConfig,
  ImportCookiesRequest,
  ImportCookiesResponse,
  ImportCsvResponse,
  ListDriversResponse,
  MoveBrowserRequest,
  PatchBrowserRequest,
  PortableCookie,
  ProbeProxyRequest,
  ProbeProxyResponse,
  StartBrowserSessionRequest,
  StartBrowserSessionResponse,
  StopBrowserResponse,
} from '@operon/sdk';

export type {
  BatchDeleteFailure,
  BrowserActivityListResponse,
  BrowserActivityLog,
  BrowserPresetItem,
  ClearBrowserActivityResponse,
  DriverCapabilitySchema,
  DriverFieldOption,
  DriverReleaseItem,
  DriverSchemaField,
  DriverSchemaRegistryResponse,
  DriverSchemaWidget,
  FingerprintConfig,
};

export type BrowserProfileRecord = BrowserResponse;
export type PortableCookieRecord = PortableCookie;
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
export type StopSessionResult = StopBrowserResponse;
export type CloneBrowserInput = CloneBrowserRequest;
export type MoveBrowserInput = MoveBrowserRequest;
export type ProbeProxyInput = ProbeProxyRequest;
export type ProbeProxyResult = ProbeProxyResponse;
export type BatchDeleteResult = BatchDeleteBrowsersResponse;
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

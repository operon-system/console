import type { KernelApiContext } from '@operon/kernel';
import type {
  BatchDeleteBrowsersResponse,
  BatchDeleteFailure,
  BrowserPresetItem,
  BrowserResponse,
  CloneBrowserRequest,
  CreateBrowserRequest,
  CreateBrowserResponse,
  CsvImportError,
  DeleteBrowserResponse,
  DriverActionResponse,
  DriverReleaseItem,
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
  SyncBrowserResponse,
} from '@operon/sdk';

import { createDaemonEndpointFetch, createOperonClient } from '@operon/sdk';

export type {
  BatchDeleteFailure,
  BrowserPresetItem,
  DriverReleaseItem,
  FingerprintConfig,
};

export type BrowserProfileRecord = BrowserResponse;
export type PortableCookieRecord = PortableCookie;
export type ExportCookiesResult = ExportCookiesResponse;
export type ImportCookiesInput = ImportCookiesRequest;
export type ImportCookiesResult = ImportCookiesResponse;
export type SyncSnapshotResult = SyncBrowserResponse;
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
  source?: 'cloud' | 'local';
  status?: 'offline' | 'online';
  workspaceId?: string;
}

export function createBrowserApi(api: KernelApiContext) {
  const client = createOperonClient({
    baseUrl: `http://127.0.0.1:${api.daemonPort}`,
    fetch: createDaemonEndpointFetch(api.localDaemonFetch),
  });

  return {
    autoDetect: () => client.browsers.autoDetect(),

    batchDelete: (ids: string[], force = false) =>
      client.browsers.batchDelete({ force, ids }),

    clone: (id: string, input: CloneBrowserInput) =>
      client.browsers.clone(id, input),

    create: (input: CreateBrowserInput) => client.browsers.create(input),

    detail: (id: string) => client.browsers.detail(id),

    exportCookies: (id: string, format: 'json' | 'netscape' = 'json') =>
      client.browsers.exportCookies(id, format),

    forceUnlock: (id: string) => client.browsers.forceUnlock(id),

    importCookies: (id: string, input: ImportCookiesInput) =>
      client.browsers.importCookies(id, input),

    importCsv: (csvString: string, workspaceId?: string) =>
      client.browsers.importCsv({ csvString, workspaceId }),

    inspectStealth: (
      id: string,
      target: 'browserscan' | 'iphey' | 'sannysoft' = 'iphey',
    ) => client.browsers.inspectStealth(id, target),

    installDriver: (version: string) =>
      client.browsers.drivers.install(version),

    killAllSessions: () => client.browsers.killAllSessions(),

    list: (params: ListBrowsersParams = {}) =>
      client.browsers.list({
        workspaceId: params.workspaceId,
        scope: params.scope,
        search: params.search?.trim() || undefined,
        source: params.source,
        status: params.status,
        hasProxy: params.hasProxy,
        platform: params.platform,
        group: params.group,
        limit: params.limit,
        offset: params.offset,
      }),

    listDrivers: () => client.browsers.drivers.list(),

    listPresets: () => client.browsers.listPresets(),

    listTrash: (
      params: { scope?: 'all' | 'workspace'; workspaceId?: string } = {},
    ) => client.browsers.listTrash(params),

    move: (id: string, input: MoveBrowserInput) =>
      client.browsers.move(id, input),

    patch: (id: string, patch: PatchBrowserPatch) =>
      client.browsers.patch(id, patch),

    probeProxy: (input: ProbeProxyInput) => client.browsers.probeProxy(input),

    remove: (id: string, force = false, permanent = false) =>
      client.browsers.remove(id, force, permanent),

    restore: (id: string) => client.browsers.restore(id),

    setDefault: (id: string) => client.browsers.setDefault(id),

    startSession: (id: string, input: StartSessionInput = {}) =>
      client.browsers.startSession(id, input),

    stopSession: (id: string, force = false) =>
      client.browsers.stopSession(id, force),

    syncSnapshot: (id: string, direction: 'pull' | 'push' = 'push') =>
      client.browsers.syncSnapshot(id, direction),

    unbind: (id: string) => client.browsers.unbind(id),

    uninstallDriver: (version: string) =>
      client.browsers.drivers.uninstall(version),

    updateExtensions: (id: string, extensions: string[]) =>
      client.browsers.updateExtensions(id, extensions),

    useDriver: (version: string) => client.browsers.drivers.use(version),
  };
}

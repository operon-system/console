import type { KernelApiContext } from '@operon/kernel';

export interface FingerprintConfig {
  acceptLang?: null | string;
  deviceMemoryGb?: null | number;
  devicePixelRatio?: null | number;
  hardwareConcurrency?: null | number;
  lang?: null | string;
  noiseLevel?: null | string;
  osPlatform?: null | string;
  osVersion?: null | string;
  screenHeight?: null | number;
  screenWidth?: null | number;
  seed?: null | number;
  webrtcMode?: null | string;
}

export interface BrowserPresetItem {
  browserBrand: string;
  deviceMemoryGb: number;
  devicePixelRatio: number;
  hardwareConcurrency: number;
  id: string;
  label: string;
  osPlatform: string;
  osVersion: string;
  screenHeight: number;
  screenWidth: number;
  secChUa: string;
  secChUaMobile: boolean;
  secChUaPlatform: string;
  userAgent: string;
}

export interface PortableCookieRecord {
  domain: string;
  expires?: null | number;
  httpOnly: boolean;
  name: string;
  path: string;
  sameSite?: null | string;
  secure: boolean;
  value: string;
}

export interface ExportCookiesResult {
  browserId: string;
  content: string;
  cookies: PortableCookieRecord[];
  count: number;
  format: 'json' | 'netscape';
}

export interface ImportCookiesInput {
  content?: string;
  cookies?: PortableCookieRecord[];
  format?: 'json' | 'netscape';
}

export interface ImportCookiesResult {
  browserId: string;
  imported: number;
  success: boolean;
}

export interface SyncSnapshotResult {
  browserId: string;
  direction: string;
  message: string;
  storageHash?: null | string;
  success: boolean;
}

export interface BrowserProfileRecord {
  cloudSyncedAt?: null | string;
  createdAt: string;
  debuggingPort?: null | number;
  deletedAt?: null | string;
  diskSizeBytes?: null | number;
  extensions: string[];
  fingerprintConfig: FingerprintConfig;
  groupName?: null | string;
  id: string;
  isDefault: boolean;
  isOnline: boolean;
  name: string;
  pid?: null | number;
  proxy?: null | string;
  proxyForwardPort?: null | number;
  proxyId?: null | string;
  source?: 'cloud' | 'local';
  startupFlags: string[];
  startupUrls?: string[];
  storageHash?: null | string;
  tags: string[];
  workspaceId: string;
  timezone?: null | string;
  updatedAt: string;
  userAgent?: null | string;
  wsUrl?: null | string;
}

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

export interface CreateBrowserInput {
  extensions?: string[];
  fingerprintConfig?: FingerprintConfig;
  groupName?: string;
  id?: string;
  name: string;
  preset?: string;
  proxy?: string;
  proxyId?: string;
  startupFlags?: string[];
  startupUrls?: string[];
  tags?: string[];
  workspaceId?: string;
  timezone?: string;
  userAgent?: string;
}

export interface CreateBrowserResult {
  browser?: BrowserProfileRecord;
  id: string;
  message: string;
  success: boolean;
}

export interface PatchBrowserPatch {
  extensions?: string[];
  fingerprintConfig?: FingerprintConfig;
  groupName?: null | string;
  name?: string;
  preset?: string;
  proxy?: null | string;
  proxyId?: null | string;
  startupFlags?: string[];
  startupUrls?: string[];
  tags?: string[];
  timezone?: null | string;
  userAgent?: null | string;
}

export interface DeleteBrowserResult {
  message: string;
  success: boolean;
}

export interface StartSessionInput {
  args?: string[];
  headless?: boolean;
  proxy?: string;
  startUrl?: string;
  startupUrls?: string[];
  viewport?: number[];
}

export interface StartSessionResult {
  browserId: string;
  debuggingPort?: null | number;
  message: string;
  pid?: null | number;
  proxyForwardPort?: null | number;
  status: string;
  userDataDir?: null | string;
  wsUrl?: null | string;
}

export interface StopSessionResult {
  message: string;
  status: string;
}

export interface CloneBrowserInput {
  copyStorage?: boolean;
  name?: string;
  newId?: string;
  preserveSeed?: boolean;
  targetWorkspaceId?: string;
}

export interface MoveBrowserInput {
  targetWorkspaceId: string;
}

export interface ProbeProxyInput {
  proxy: string;
  timeoutSecs?: number;
}

export interface ProbeProxyResult {
  alive: boolean;
  colo?: null | string;
  country?: null | string;
  egressIp?: null | string;
  error?: null | string;
  protocol: string;
  proxyUrl: string;
  rttMs: number;
}

export interface BatchDeleteFailure {
  id: string;
  reason: string;
}

export interface BatchDeleteResult {
  deleted: string[];
  errors: BatchDeleteFailure[];
  skipped: BatchDeleteFailure[];
}

export interface ImportCsvErrorItem {
  reason: string;
  row: number;
}

export interface ImportCsvResult {
  errors: ImportCsvErrorItem[];
  imported: number;
  message: string;
  skipped: number;
  status: string;
}

export interface DriverReleaseItem {
  channel: string;
  installed: boolean;
  isActive: boolean;
  notes: string;
  sizeMb?: null | number;
  status: string;
  tag: string;
  version: string;
}

export interface ListDriversResult {
  activeVersion: string;
  releases: DriverReleaseItem[];
}

export interface DriverActionResult {
  message: string;
  success: boolean;
  version: string;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function createBrowserApi(api: KernelApiContext) {
  return {
    autoDetect: () =>
      api.localDaemonFetch<BrowserProfileRecord[]>(
        '/api/v1/browsers/auto-detect',
        { method: 'POST' },
      ),

    batchDelete: (ids: string[], force = false) =>
      api.localDaemonFetch<BatchDeleteResult>('/api/v1/browsers/batch/delete', {
        body: JSON.stringify({ force, ids }),
        headers: JSON_HEADERS,
        method: 'POST',
      }),

    clone: (id: string, input: CloneBrowserInput) =>
      api.localDaemonFetch<BrowserProfileRecord>(
        `/api/v1/browsers/${encodeURIComponent(id)}/clone`,
        {
          body: JSON.stringify(input),
          headers: JSON_HEADERS,
          method: 'POST',
        },
      ),

    create: (input: CreateBrowserInput) =>
      api.localDaemonFetch<CreateBrowserResult>('/api/v1/browsers', {
        body: JSON.stringify(input),
        headers: JSON_HEADERS,
        method: 'POST',
      }),

    detail: (id: string) =>
      api.localDaemonFetch<BrowserProfileRecord>(
        `/api/v1/browsers/${encodeURIComponent(id)}`,
      ),

    installDriver: (version: string) =>
      api.localDaemonFetch<DriverActionResult>(
        `/api/v1/browsers/drivers/${encodeURIComponent(version)}/install`,
        { method: 'POST' },
      ),

    killAllSessions: () =>
      api.localDaemonFetch<{ message: string; success: boolean }>(
        '/api/v1/browsers/sessions',
        { method: 'DELETE' },
      ),

    listDrivers: () =>
      api.localDaemonFetch<ListDriversResult>('/api/v1/browsers/drivers'),

    uninstallDriver: (version: string) =>
      api.localDaemonFetch<DriverActionResult>(
        `/api/v1/browsers/drivers/${encodeURIComponent(version)}`,
        { method: 'DELETE' },
      ),

    useDriver: (version: string) =>
      api.localDaemonFetch<DriverActionResult>(
        `/api/v1/browsers/drivers/${encodeURIComponent(version)}/use`,
        { method: 'POST' },
      ),

    importCsv: (csvString: string, workspaceId?: string) =>
      api.localDaemonFetch<ImportCsvResult>('/api/v1/browsers/import-csv', {
        body: JSON.stringify({ csvString, workspaceId }),
        headers: JSON_HEADERS,
        method: 'POST',
      }),

    list: (params: ListBrowsersParams = {}) => {
      const qs = new URLSearchParams();
      if (params.workspaceId) qs.set('workspaceId', params.workspaceId);
      if (params.scope) qs.set('scope', params.scope);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      if (params.source) qs.set('source', params.source);
      if (params.status) qs.set('status', params.status);
      if (params.hasProxy !== undefined) {
        qs.set('hasProxy', String(params.hasProxy));
      }
      if (params.platform) qs.set('platform', params.platform);
      if (params.group) qs.set('group', params.group);
      if (params.limit !== undefined) qs.set('limit', String(params.limit));
      if (params.offset !== undefined) qs.set('offset', String(params.offset));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return api.localDaemonFetch<BrowserProfileRecord[]>(
        `/api/v1/browsers${suffix}`,
      );
    },

    move: (id: string, input: MoveBrowserInput) =>
      api.localDaemonFetch<BrowserProfileRecord>(
        `/api/v1/browsers/${encodeURIComponent(id)}/move`,
        {
          body: JSON.stringify(input),
          headers: JSON_HEADERS,
          method: 'POST',
        },
      ),

    patch: (id: string, patch: PatchBrowserPatch) =>
      api.localDaemonFetch<BrowserProfileRecord>(
        `/api/v1/browsers/${encodeURIComponent(id)}`,
        {
          body: JSON.stringify(patch),
          headers: JSON_HEADERS,
          method: 'PATCH',
        },
      ),

    probeProxy: (input: ProbeProxyInput) =>
      api.localDaemonFetch<ProbeProxyResult>('/api/v1/browsers/proxy/probe', {
        body: JSON.stringify(input),
        headers: JSON_HEADERS,
        method: 'POST',
      }),

    remove: (id: string, force = false, permanent = false) =>
      api.localDaemonFetch<DeleteBrowserResult>(
        `/api/v1/browsers/${encodeURIComponent(id)}?force=${force}${permanent ? '&permanent=true' : ''}`,
        { method: 'DELETE' },
      ),

    listPresets: () =>
      api.localDaemonFetch<BrowserPresetItem[]>('/api/v1/browsers/presets'),

    listTrash: (
      params: { scope?: 'all' | 'workspace'; workspaceId?: string } = {},
    ) => {
      const qs = new URLSearchParams();
      if (params.scope) qs.set('scope', params.scope);
      if (params.workspaceId) qs.set('workspaceId', params.workspaceId);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return api.localDaemonFetch<BrowserProfileRecord[]>(
        `/api/v1/browsers/trash${suffix}`,
      );
    },

    restore: (id: string) =>
      api.localDaemonFetch<BrowserProfileRecord>(
        `/api/v1/browsers/${encodeURIComponent(id)}/restore`,
        { method: 'POST' },
      ),

    exportCookies: (id: string, format: 'json' | 'netscape' = 'json') =>
      api.localDaemonFetch<ExportCookiesResult>(
        `/api/v1/browsers/${encodeURIComponent(id)}/cookies?format=${format}`,
      ),

    importCookies: (id: string, input: ImportCookiesInput) =>
      api.localDaemonFetch<ImportCookiesResult>(
        `/api/v1/browsers/${encodeURIComponent(id)}/cookies/import`,
        {
          body: JSON.stringify(input),
          headers: JSON_HEADERS,
          method: 'POST',
        },
      ),

    inspectStealth: (
      id: string,
      target: 'browserscan' | 'iphey' | 'sannysoft' = 'iphey',
    ) =>
      api.localDaemonFetch<StartSessionResult>(
        `/api/v1/browsers/${encodeURIComponent(id)}/inspect`,
        {
          body: JSON.stringify({ target }),
          headers: JSON_HEADERS,
          method: 'POST',
        },
      ),

    syncSnapshot: (id: string, direction: 'pull' | 'push' = 'push') =>
      api.localDaemonFetch<SyncSnapshotResult>(
        `/api/v1/browsers/${encodeURIComponent(id)}/sync`,
        {
          body: JSON.stringify({ direction }),
          headers: JSON_HEADERS,
          method: 'POST',
        },
      ),

    forceUnlock: (id: string) =>
      api.localDaemonFetch<{ message: string; success: boolean }>(
        `/api/v1/browsers/${encodeURIComponent(id)}/unlock`,
        { method: 'POST' },
      ),

    setDefault: (id: string) =>
      api.localDaemonFetch<{ defaultProfileId: string; success: boolean }>(
        `/api/v1/browsers/${encodeURIComponent(id)}/set-default`,
        { method: 'POST' },
      ),

    startSession: (id: string, input: StartSessionInput = {}) =>
      api.localDaemonFetch<StartSessionResult>(
        `/api/v1/browsers/${encodeURIComponent(id)}/session`,
        {
          body: JSON.stringify(input),
          headers: JSON_HEADERS,
          method: 'POST',
        },
      ),

    stopSession: (id: string, force = false) =>
      api.localDaemonFetch<StopSessionResult>(
        `/api/v1/browsers/${encodeURIComponent(id)}/session?force=${force}`,
        { method: 'DELETE' },
      ),

    unbind: (id: string) =>
      api.localDaemonFetch<{
        cloudReleased: boolean;
        id: string;
        message: string;
        success: boolean;
      }>(`/api/v1/browsers/${encodeURIComponent(id)}/unbind`, {
        method: 'POST',
      }),

    updateExtensions: (id: string, extensions: string[]) =>
      api.localDaemonFetch<BrowserProfileRecord>(
        `/api/v1/browsers/${encodeURIComponent(id)}/extensions`,
        {
          body: JSON.stringify({ extensions }),
          headers: JSON_HEADERS,
          method: 'PUT',
        },
      ),
  };
}

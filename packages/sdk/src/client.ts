import type {
  AccessTokenListResponse,
  AccessTokenRecord,
  AddChatCheckpointRequest,
  AutoDetectBrowsersRequest,
  BatchCreateBrowsersRequest,
  BatchCreateBrowsersResponse,
  BatchDeleteBrowserActivityRequest,
  BatchDeleteBrowsersRequest,
  BatchDeleteBrowsersResponse,
  BatchDeleteNotificationsRequest,
  BatchImportProxiesRequest,
  BatchImportProxiesResponse,
  BatchNavigateBrowsersRequest,
  BatchNavigateBrowsersResponse,
  BatchPatchBrowsersRequest,
  BatchPatchBrowsersResponse,
  BrowserActivityListResponse,
  BrowserPresetItem,
  BrowserResponse,
  BrowserScreenshotResponse,
  BrowsersSettings,
  BrowserSyncStatusResponse,
  BrowserTabActionRequest,
  BrowserTabActionResponse,
  BrowserTabsResponse,
  BulkUpdateTasksRequest,
  ChatCheckpointsResponse,
  ChatThreadStateResponse,
  ChatWorkspaceStateResponse,
  CiDeleteResponse,
  CiLogsApiResponse,
  CiRunHistoryItem,
  CiRunPayload,
  CiRunTriggerResponse,
  ClearBrowserActivityResponse,
  ClearBrowserStorageRequest,
  ClearBrowserStorageResponse,
  ClearWorkspaceBrowserActivityQuery,
  CloneBrowserRequest,
  CreateAccessTokenRequest,
  CreateAccessTokenResponse,
  CreateBrowserRequest,
  CreateBrowserResponse,
  CreateProxyRequest,
  CreateTaskRequest,
  CreateWorkspaceRequest,
  CredentialList,
  DeleteAccessTokenResponse,
  DeleteBrowserResponse,
  DeleteWorkspaceResponse,
  DriverActionResponse,
  DriverSchemaRegistryResponse,
  EvaluateBrowserScriptRequest,
  EvaluateBrowserScriptResponse,
  ExportBundleResponse,
  ExportCookiesResponse,
  FocusBrowserResponse,
  HealthResponse,
  ImportBundleRequest,
  ImportBundleResponse,
  ImportCookiesRequest,
  ImportCookiesResponse,
  ImportCsvPayload,
  ImportCsvResponse,
  ListBrowsersQuery,
  ListDriversResponse,
  ListProxiesQuery,
  ListTrashBrowsersQuery,
  ListWorkspaceBrowserActivityQuery,
  MarkNotificationsReadRequest,
  MigrateWorkspacesRequest,
  MoveBrowserRequest,
  NotificationsStateResponse,
  OperatorProfileRecord,
  PatchBrowserRequest,
  PatchProxyRequest,
  PatchTaskRequest,
  ProbeProxyRequest,
  ProbeProxyResponse,
  ProcessOutputPage,
  ProcessSummary,
  ProxyResponse,
  ResetDbRequest,
  ResetDbResponse,
  RunnerIdentityResponse,
  SaveChatThreadStateRequest,
  SecretOpResult,
  SecretStoreStatus,
  SetDefaultBrowserResponse,
  SetNotificationsDndRequest,
  SetSecretRequest,
  SideloadExtensionPayload,
  SideloadExtensionResponse,
  StartBrowserSessionRequest,
  StartBrowserSessionResponse,
  StartBrowserSyncRequest,
  StealthAuditResponse,
  StopBrowserResponse,
  StoredChatThreadSummary,
  StoredNotification,
  SwitchWorkspaceResponse,
  SystemMetricsResponse,
  SystemMonitorsResponse,
  SystemResponse,
  TaskMutationCountResponse,
  TaskRecord,
  TileBrowserWindowsRequest,
  TileBrowserWindowsResponse,
  UnbindBrowserResponse,
  UpdateBrowserRequest,
  UpdateBrowserResponse,
  UpdateBrowsersSettingsRequest,
  UpdateChatWorkspaceRequest,
  UpdateOperatorProfileRequest,
  UpdateWorkspaceRequest,
  WorkspaceListResponse,
  WorkspaceRecord,
} from './types';

export const DEFAULT_DAEMON_URL = 'http://127.0.0.1:8765';

export type DaemonEndpointInvoker = (
  endpoint: string,
  options?: RequestInit,
) => Promise<unknown>;

export type AuthTokenProvider =
  | (() => Promise<string | undefined> | string | undefined)
  | string;

export interface OperonClientOptions {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  headers?: (() => HeadersInit | Promise<HeadersInit>) | HeadersInit;
  timeoutMs?: number;
  token?: AuthTokenProvider;
}

export class OperonApiError extends Error {
  readonly details?: unknown;
  readonly status: number;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'OperonApiError';
    this.status = status;
    this.details = details;
  }
}

/**
 * Adapts a host `(endpoint, options?) => Promise<unknown>` invoker (such as `KernelApiContext.localDaemonFetch`)
 * to standard `fetch` so micro-apps share `createOperonClient` without losing test mocks.
 */
export function createDaemonEndpointFetch(
  invoke: DaemonEndpointInvoker,
): typeof globalThis.fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    init?.signal?.throwIfAborted?.();
    let rawUrl: string;
    if (typeof input === 'string') {
      rawUrl = input;
    } else if (input instanceof URL) {
      rawUrl = input.toString();
    } else {
      rawUrl = input.url;
    }
    const endpoint = rawUrl.replace(/^https?:\/\/[^/]+/, '') || '/';
    const method = (init?.method ?? 'GET').toUpperCase();

    const headersRecord: Record<string, string> = {};
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => {
        headersRecord[key === 'content-type' ? 'Content-Type' : key] = value;
      });
    }

    const hasHeaders = Object.keys(headersRecord).length > 0;
    const isPlainGet =
      method === 'GET' &&
      init?.body === undefined &&
      !hasHeaders &&
      !init?.signal;

    const invokePromise = isPlainGet
      ? invoke(endpoint)
      : invoke(endpoint, {
          method,
          ...(init?.body === undefined ? {} : { body: init.body }),
          ...(hasHeaders ? { headers: headersRecord } : {}),
          ...(init?.signal ? { signal: init.signal } : {}),
        });

    const signal = init?.signal;
    const data = await (signal
      ? new Promise<unknown>((resolve, reject) => {
          const onAbort = () => {
            reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener('abort', onAbort, { once: true });
          invokePromise.then(
            (val) => {
              signal.removeEventListener('abort', onAbort);
              resolve(val);
            },
            (error) => {
              signal.removeEventListener('abort', onAbort);
              reject(error);
            },
          );
        })
      : invokePromise);

    return {
      json: async () => (data === undefined ? null : data),
      ok: true,
      status: 200,
    } as unknown as Response;
  }) as typeof globalThis.fetch;
}

function buildQuery(params?: Record<string, unknown>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export async function resolveClientHeaders(
  baseHeaders?: OperonClientOptions['headers'],
  token?: AuthTokenProvider,
  initHeaders?: HeadersInit,
  hasBody?: boolean,
): Promise<Headers | undefined> {
  const resolvedBase =
    typeof baseHeaders === 'function' ? await baseHeaders() : baseHeaders;
  const resolvedToken = typeof token === 'function' ? await token() : token;

  if (!resolvedBase && !resolvedToken && !initHeaders && !hasBody) {
    return undefined;
  }

  const headers = new Headers(resolvedBase);
  if (initHeaders) {
    new Headers(initHeaders).forEach((value, key) => headers.set(key, value));
  }
  if (resolvedToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${resolvedToken}`);
  }
  if (hasBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

export function createOperonClient(options: OperonClientOptions = {}) {
  const baseUrl = (options.baseUrl || DEFAULT_DAEMON_URL).replace(/\/+$/, '');
  const fetchFn = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 5000;

  async function request<T>(
    path: string,
    init: RequestInit = {},
    overrideTimeoutMs?: number,
  ): Promise<T> {
    const controller = new AbortController();
    const externalSignal = init.signal;
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    const ms = overrideTimeoutMs ?? timeoutMs;
    const timer = ms > 0 ? setTimeout(() => controller.abort(), ms) : undefined;

    try {
      const headers = await resolveClientHeaders(
        options.headers,
        options.token,
        init.headers,
        init.body !== undefined,
      );

      const res = await fetchFn(`${baseUrl}${path}`, {
        ...init,
        ...(headers ? { headers } : {}),
        signal: controller.signal,
      });

      let parsed: unknown;
      if (typeof res.text === 'function') {
        const rawText = await res.text();
        if (rawText) {
          try {
            parsed = JSON.parse(rawText);
          } catch {
            parsed = rawText;
          }
        }
      } else if (typeof res.json === 'function') {
        parsed = await res.json().catch(() => undefined);
      }

      if (!res.ok) {
        const errObj =
          parsed && typeof parsed === 'object'
            ? (parsed as Record<string, unknown>)
            : undefined;
        const msg =
          (typeof errObj?.error === 'string' && errObj.error) ||
          (typeof errObj?.message === 'string' && errObj.message) ||
          `HTTP ${res.status}`;
        throw new OperonApiError(res.status, msg, parsed);
      }

      return parsed as T;
    } finally {
      if (timer) clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return {
    baseUrl,

    health: (signal?: AbortSignal) =>
      request<HealthResponse>('/api/v1/health', { method: 'GET', signal }),

    accessTokens: {
      create: (body: CreateAccessTokenRequest) =>
        request<CreateAccessTokenResponse>('/api/v1/access-tokens', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      list: () =>
        request<AccessTokenListResponse>('/api/v1/access-tokens', {
          method: 'GET',
        }),

      remove: (id: string) =>
        request<DeleteAccessTokenResponse>(
          `/api/v1/access-tokens/${encodeURIComponent(id)}`,
          { method: 'DELETE' },
        ),

      revoke: (id: string) =>
        request<AccessTokenRecord>(
          `/api/v1/access-tokens/${encodeURIComponent(id)}/revoke`,
          { method: 'POST' },
        ),
    },

    browsers: {
      autoDetect: (body?: AutoDetectBrowsersRequest) =>
        request<BrowserResponse[]>('/api/v1/browsers/auto-detect', {
          ...(body ? { body: JSON.stringify(body) } : {}),
          method: 'POST',
        }),

      batchCreate: (body: BatchCreateBrowsersRequest) =>
        request<BatchCreateBrowsersResponse>('/api/v1/browsers/batch', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      batchNavigate: (body: BatchNavigateBrowsersRequest) =>
        request<BatchNavigateBrowsersResponse>(
          '/api/v1/browsers/batch/navigate',
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
          30_000,
        ),

      captureScreenshot: (
        id: string,
        query?: {
          format?: 'jpeg' | 'png';
          fullPage?: boolean;
          quality?: number;
          targetId?: string;
        },
      ) =>
        request<BrowserScreenshotResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/screenshot${buildQuery({
            ...query,
            _t: Date.now(),
          })}`,
          { cache: 'no-store', method: 'GET' },
          30_000,
        ),

      clearStorage: (id: string, body: ClearBrowserStorageRequest = {}) =>
        request<ClearBrowserStorageResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/storage/clear`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
          30_000,
        ),

      evaluate: (id: string, body: EvaluateBrowserScriptRequest) =>
        request<EvaluateBrowserScriptResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/evaluate`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
          30_000,
        ),

      batchDelete: (body: BatchDeleteBrowsersRequest) =>
        request<BatchDeleteBrowsersResponse>('/api/v1/browsers/batch/delete', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      batchPatch: (body: BatchPatchBrowsersRequest) =>
        request<BatchPatchBrowsersResponse>('/api/v1/browsers/batch/patch', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      batchDeleteActivity: (body: BatchDeleteBrowserActivityRequest) =>
        request<ClearBrowserActivityResponse>(
          '/api/v1/browsers/activity/batch/delete',
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
        ),

      clearActivity: (id: string) =>
        request<ClearBrowserActivityResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/activity`,
          { method: 'DELETE' },
        ),

      clearWorkspaceActivity: (query?: ClearWorkspaceBrowserActivityQuery) =>
        request<ClearBrowserActivityResponse>(
          `/api/v1/browsers/activity${buildQuery(query ?? undefined)}`,
          { method: 'DELETE' },
        ),

      clone: (id: string, body: CloneBrowserRequest) =>
        request<BrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/clone`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
        ),

      create: (body: CreateBrowserRequest) =>
        request<CreateBrowserResponse>('/api/v1/browsers', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      detail: (id: string) =>
        request<BrowserResponse>(`/api/v1/browsers/${encodeURIComponent(id)}`, {
          method: 'GET',
        }),

      drivers: {
        cancel: (version: string) =>
          request<DriverActionResponse>(
            `/api/v1/browsers/drivers/${encodeURIComponent(version)}/cancel`,
            { method: 'POST' },
          ),

        install: (version: string) =>
          request<DriverActionResponse>(
            `/api/v1/browsers/drivers/${encodeURIComponent(version)}/install`,
            { method: 'POST' },
          ),

        list: () =>
          request<ListDriversResponse>('/api/v1/browsers/drivers', {
            method: 'GET',
          }),

        schema: (version?: string) =>
          request<DriverSchemaRegistryResponse>(
            `/api/v1/browsers/drivers/schema${buildQuery({ version })}`,
            { method: 'GET' },
          ),

        uninstall: (version: string) =>
          request<DriverActionResponse>(
            `/api/v1/browsers/drivers/${encodeURIComponent(version)}`,
            { method: 'DELETE' },
          ),

        use: (version: string) =>
          request<DriverActionResponse>(
            `/api/v1/browsers/drivers/${encodeURIComponent(version)}/use`,
            { method: 'POST' },
          ),
      },

      exportBundle: (id: string, includeProxy = false) =>
        request<ExportBundleResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/export-zip${buildQuery(
            includeProxy ? { includeProxy: true } : undefined,
          )}`,
          { method: 'GET' },
          120_000,
        ),

      exportCookies: (id: string, format: 'json' | 'netscape' = 'json') =>
        request<ExportCookiesResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/cookies${buildQuery({ format })}`,
          { method: 'GET' },
        ),

      focus: (id: string) =>
        request<FocusBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/focus`,
          { method: 'POST' },
        ),

      importBundle: (body: ImportBundleRequest) =>
        request<ImportBundleResponse>(
          '/api/v1/browsers/import-zip',
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
          120_000,
        ),

      importCookies: (id: string, body: ImportCookiesRequest) =>
        request<ImportCookiesResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/cookies/import`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
        ),

      importCsv: (body: ImportCsvPayload) =>
        request<ImportCsvResponse>('/api/v1/browsers/import-csv', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      inspectStealth: (id: string, mode: 'offline_cdp' = 'offline_cdp') =>
        request<StealthAuditResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/inspect`,
          {
            body: JSON.stringify({ mode }),
            method: 'POST',
          },
        ),

      killAllSessions: () =>
        request<SystemResponse>('/api/v1/browsers/sessions', {
          method: 'DELETE',
        }),

      list: (query?: ListBrowsersQuery) =>
        request<BrowserResponse[]>(
          `/api/v1/browsers${buildQuery(query ?? undefined)}`,
          { method: 'GET' },
        ),

      listActivity: (id: string, limit = 100) =>
        request<BrowserActivityListResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/activity${buildQuery({ limit })}`,
          { method: 'GET' },
        ),

      listWorkspaceActivity: (query?: ListWorkspaceBrowserActivityQuery) =>
        request<BrowserActivityListResponse>(
          `/api/v1/browsers/activity${buildQuery(query ?? undefined)}`,
          { method: 'GET' },
        ),

      listPresets: () =>
        request<BrowserPresetItem[]>('/api/v1/browsers/presets', {
          method: 'GET',
        }),

      listTabs: (id: string) =>
        request<BrowserTabsResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/tabs`,
          { method: 'GET' },
        ),

      operateTab: (id: string, body: BrowserTabActionRequest) =>
        request<BrowserTabActionResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/tabs`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
          30_000,
        ),

      activateTab: (id: string, targetId: string) =>
        request<BrowserTabActionResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/tabs/${encodeURIComponent(targetId)}/activate`,
          { method: 'POST' },
        ),

      closeTab: (id: string, targetId: string) =>
        request<BrowserTabActionResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/tabs/${encodeURIComponent(targetId)}`,
          { method: 'DELETE' },
        ),

      listTrash: (query?: ListTrashBrowsersQuery) =>
        request<BrowserResponse[]>(
          `/api/v1/browsers/trash${buildQuery(query ?? undefined)}`,
          { method: 'GET' },
        ),

      move: (id: string, body: MoveBrowserRequest) =>
        request<BrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/move`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
        ),

      patch: (id: string, body: PatchBrowserRequest) =>
        request<BrowserResponse>(`/api/v1/browsers/${encodeURIComponent(id)}`, {
          body: JSON.stringify(body),
          method: 'PATCH',
        }),

      probeProxy: (body: ProbeProxyRequest, signal?: AbortSignal) =>
        request<ProbeProxyResponse>('/api/v1/browsers/proxy/probe', {
          body: JSON.stringify(body),
          method: 'POST',
          signal,
        }),

      remove: (id: string, force = false, permanent = false) =>
        request<DeleteBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}${buildQuery({
            force,
            permanent: permanent ? true : undefined,
          })}`,
          { method: 'DELETE' },
        ),

      replace: (id: string, body: UpdateBrowserRequest) =>
        request<UpdateBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}`,
          {
            body: JSON.stringify(body),
            method: 'PUT',
          },
        ),

      restore: (id: string) =>
        request<BrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/restore`,
          { method: 'POST' },
        ),

      setDefault: (id: string) =>
        request<SetDefaultBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/set-default`,
          { method: 'POST' },
        ),

      sideloadExtension: (id: string, body: SideloadExtensionPayload) =>
        request<SideloadExtensionResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/extensions`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
        ),

      getSyncStatus: () =>
        request<BrowserSyncStatusResponse>('/api/v1/browsers/sync', {
          method: 'GET',
        }),

      startSync: (body: StartBrowserSyncRequest) =>
        request<BrowserSyncStatusResponse>('/api/v1/browsers/sync/start', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      stopSync: () =>
        request<BrowserSyncStatusResponse>('/api/v1/browsers/sync/stop', {
          method: 'POST',
        }),

      startSession: (id: string, body: StartBrowserSessionRequest = {}) =>
        request<StartBrowserSessionResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/session`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
          300_000,
        ),

      stopSession: (id: string, force?: boolean) =>
        request<StopBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/session${buildQuery(
            force === undefined ? undefined : { force },
          )}`,
          { method: 'DELETE' },
        ),

      tileWindows: (body: TileBrowserWindowsRequest = {}) =>
        request<TileBrowserWindowsResponse>('/api/v1/browsers/grid/tile', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      unbind: (id: string) =>
        request<UnbindBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/unbind`,
          { method: 'POST' },
        ),

      settings: {
        get: () =>
          request<BrowsersSettings>('/api/v1/browsers/settings', {
            method: 'GET',
          }),

        patch: (body: UpdateBrowsersSettingsRequest) =>
          request<BrowsersSettings>('/api/v1/browsers/settings', {
            body: JSON.stringify(body),
            method: 'PATCH',
          }),

        update: (body: BrowsersSettings) =>
          request<BrowsersSettings>('/api/v1/browsers/settings', {
            body: JSON.stringify(body),
            method: 'PUT',
          }),
      },

      updateExtensions: (id: string, extensions: string[]) =>
        request<BrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/extensions`,
          {
            body: JSON.stringify({ extensions }),
            method: 'PUT',
          },
        ),
    },

    proxies: {
      batchImport: (body: BatchImportProxiesRequest) =>
        request<BatchImportProxiesResponse>('/api/v1/proxies/batch-import', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      create: (body: CreateProxyRequest) =>
        request<ProxyResponse>('/api/v1/proxies', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      list: (query?: ListProxiesQuery) =>
        request<ProxyResponse[]>(
          `/api/v1/proxies${buildQuery(query ?? undefined)}`,
          { method: 'GET' },
        ),

      patch: (id: string, body: PatchProxyRequest) =>
        request<ProxyResponse>(`/api/v1/proxies/${encodeURIComponent(id)}`, {
          body: JSON.stringify(body),
          method: 'PATCH',
        }),

      probe: (id: string) =>
        request<ProxyResponse>(
          `/api/v1/proxies/${encodeURIComponent(id)}/probe`,
          { method: 'POST' },
        ),

      remove: (id: string) =>
        request<SystemResponse>(`/api/v1/proxies/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
    },

    secrets: {
      credentials: {
        list: () =>
          request<CredentialList>('/api/v1/secrets/credentials', {
            method: 'GET',
          }),

        remove: (name: string) =>
          request<SecretOpResult>(
            `/api/v1/secrets/credentials/${encodeURIComponent(name)}`,
            { method: 'DELETE' },
          ),

        set: (body: SetSecretRequest) =>
          request<SecretOpResult>('/api/v1/secrets/credentials', {
            body: JSON.stringify(body),
            method: 'POST',
          }),
      },

      status: () =>
        request<SecretStoreStatus>('/api/v1/secrets', { method: 'GET' }),
    },

    tasks: {
      batchDelete: (ids: string[]) =>
        request<TaskMutationCountResponse>('/api/v1/tasks/batch/delete', {
          body: JSON.stringify({ ids }),
          method: 'POST',
        }),

      bulkUpdate: (body: BulkUpdateTasksRequest) =>
        request<TaskMutationCountResponse>('/api/v1/tasks/bulk', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      create: (body: CreateTaskRequest) =>
        request<TaskRecord>('/api/v1/tasks', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      list: (workspaceId?: string) =>
        request<TaskRecord[]>(
          `/api/v1/tasks${buildQuery(workspaceId ? { workspaceId } : undefined)}`,
          { method: 'GET' },
        ),

      patch: (id: string, body: PatchTaskRequest) =>
        request<TaskRecord>(`/api/v1/tasks/${encodeURIComponent(id)}`, {
          body: JSON.stringify(body),
          method: 'PATCH',
        }),

      remove: (id: string) =>
        request<TaskMutationCountResponse>(
          `/api/v1/tasks/${encodeURIComponent(id)}`,
          { method: 'DELETE' },
        ),
    },

    system: {
      ciLogs: {
        clear: () =>
          request<CiDeleteResponse>('/api/v1/system/ci-logs', {
            method: 'DELETE',
          }),

        delete: (runId: string) =>
          request<CiDeleteResponse>(
            `/api/v1/system/ci-logs/${encodeURIComponent(runId)}`,
            { method: 'DELETE' },
          ),

        get: (runId: string) =>
          request<CiRunHistoryItem>(
            `/api/v1/system/ci-logs/${encodeURIComponent(runId)}`,
            { method: 'GET' },
          ),

        list: (
          options: {
            includeContent?: boolean;
            includeWorkflows?: boolean;
          } = {},
        ) =>
          request<CiLogsApiResponse>(
            `/api/v1/system/ci-logs${buildQuery({
              includeContent:
                options.includeContent === false ? 'false' : undefined,
              includeWorkflows:
                options.includeWorkflows === false ? 'false' : undefined,
            })}`,
            { method: 'GET' },
          ),

        triggerRun: (payload: CiRunPayload) =>
          request<CiRunTriggerResponse>('/api/v1/system/ci-run', {
            body: JSON.stringify(payload),
            method: 'POST',
          }),
      },

      clearProcesses: () =>
        request<SystemResponse>('/api/v1/system/processes', {
          method: 'DELETE',
        }),

      dbReset: (body: ResetDbRequest = {}) =>
        request<ResetDbResponse>('/api/v1/system/db/reset', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

      info: () =>
        request<RunnerIdentityResponse>('/api/v1/system/info', {
          method: 'GET',
        }),

      listProcesses: (kind?: string) =>
        request<ProcessSummary[]>(
          `/api/v1/system/processes${buildQuery(kind ? { kind } : undefined)}`,
          { method: 'GET' },
        ),

      metrics: () =>
        request<SystemMetricsResponse>('/api/v1/system/metrics', {
          method: 'GET',
        }),

      monitors: () =>
        request<SystemMonitorsResponse>('/api/v1/system/monitors', {
          method: 'GET',
        }),

      processOutput: (runId: string, afterSeq = 0) =>
        request<ProcessOutputPage>(
          `/api/v1/system/processes/${encodeURIComponent(runId)}/output?afterSeq=${afterSeq}`,
          { method: 'GET' },
        ),

      stopProcess: (runId: string) =>
        request<ProcessSummary>(
          `/api/v1/system/processes/${encodeURIComponent(runId)}`,
          { method: 'DELETE' },
        ),

      workspaces: {
        create: (body: CreateWorkspaceRequest) =>
          request<WorkspaceRecord>('/api/v1/system/workspaces', {
            body: JSON.stringify(body),
            method: 'POST',
          }),

        list: () =>
          request<WorkspaceListResponse>('/api/v1/system/workspaces', {
            method: 'GET',
          }),

        migrate: (body: MigrateWorkspacesRequest) =>
          request<WorkspaceListResponse>('/api/v1/system/workspaces/migrate', {
            body: JSON.stringify(body),
            method: 'POST',
          }),

        remove: (id: string) =>
          request<DeleteWorkspaceResponse>(
            `/api/v1/system/workspaces/${encodeURIComponent(id)}`,
            { method: 'DELETE' },
          ),

        switchWorkspace: (workspaceId: string) =>
          request<SwitchWorkspaceResponse>('/api/v1/system/workspaces/switch', {
            body: JSON.stringify({ workspaceId }),
            method: 'POST',
          }),

        update: (id: string, body: UpdateWorkspaceRequest) =>
          request<WorkspaceRecord>(
            `/api/v1/system/workspaces/${encodeURIComponent(id)}`,
            {
              body: JSON.stringify(body),
              method: 'PATCH',
            },
          ),
      },

      profile: {
        get: () =>
          request<OperatorProfileRecord>('/api/v1/system/profile', {
            method: 'GET',
          }),

        update: (body: UpdateOperatorProfileRequest) =>
          request<OperatorProfileRecord>('/api/v1/system/profile', {
            body: JSON.stringify(body),
            method: 'PUT',
          }),
      },

      notifications: {
        batchDelete: (ids: string[]) =>
          request<SystemResponse>('/api/v1/system/notifications/batch-delete', {
            body: JSON.stringify({
              ids,
            } satisfies BatchDeleteNotificationsRequest),
            method: 'POST',
          }),

        clear: () =>
          request<SystemResponse>('/api/v1/system/notifications', {
            method: 'DELETE',
          }),

        list: () =>
          request<NotificationsStateResponse>('/api/v1/system/notifications', {
            method: 'GET',
          }),

        markRead: (payload: MarkNotificationsReadRequest) =>
          request<SystemResponse>('/api/v1/system/notifications/read', {
            body: JSON.stringify(payload),
            method: 'POST',
          }),

        setDnd: (doNotDisturb: boolean) =>
          request<SetNotificationsDndRequest>(
            '/api/v1/system/notifications/dnd',
            {
              body: JSON.stringify({ doNotDisturb }),
              method: 'PUT',
            },
          ),

        upsert: (item: StoredNotification) =>
          request<StoredNotification>('/api/v1/system/notifications', {
            body: JSON.stringify(item),
            method: 'POST',
          }),
      },
    },

    chat: {
      threads: {
        addCheckpoint: (id: string, entry: unknown) =>
          request<ChatCheckpointsResponse>(
            `/api/v1/chat/threads/${encodeURIComponent(id)}/checkpoints`,
            {
              body: JSON.stringify({
                entry,
              } satisfies AddChatCheckpointRequest),
              method: 'POST',
            },
          ),

        create: (summary: StoredChatThreadSummary) =>
          request<StoredChatThreadSummary>('/api/v1/chat/threads', {
            body: JSON.stringify(summary),
            method: 'POST',
          }),

        getState: (id: string) =>
          request<ChatThreadStateResponse>(
            `/api/v1/chat/threads/${encodeURIComponent(id)}`,
            { method: 'GET' },
          ),

        remove: (id: string) =>
          request<SystemResponse>(
            `/api/v1/chat/threads/${encodeURIComponent(id)}`,
            { method: 'DELETE' },
          ),

        saveState: (id: string, body: SaveChatThreadStateRequest) =>
          request<SystemResponse>(
            `/api/v1/chat/threads/${encodeURIComponent(id)}`,
            {
              body: JSON.stringify(body),
              method: 'PUT',
            },
          ),
      },

      workspace: {
        get: () =>
          request<ChatWorkspaceStateResponse>('/api/v1/chat/workspace', {
            method: 'GET',
          }),

        update: (body: UpdateChatWorkspaceRequest) =>
          request<SystemResponse>('/api/v1/chat/workspace', {
            body: JSON.stringify(body),
            method: 'PUT',
          }),
      },
    },
  };
}

export type OperonClient = ReturnType<typeof createOperonClient>;

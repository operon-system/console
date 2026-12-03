import type {
  AppSettings,
  BatchDeleteBrowsersRequest,
  BatchDeleteBrowsersResponse,
  BatchImportProxiesRequest,
  BatchImportProxiesResponse,
  BrowserPresetItem,
  BrowserResponse,
  BulkUpdateTasksRequest,
  CiDeleteResponse,
  CiLogsApiResponse,
  CiRunHistoryItem,
  CiRunPayload,
  CiRunTriggerResponse,
  CloneBrowserRequest,
  CloudLoginRequest,
  CloudLoginResponse,
  CloudLogoutResponse,
  CloudStatusResponse,
  CloudSyncResponse,
  CreateBrowserRequest,
  CreateBrowserResponse,
  CreateProxyRequest,
  CreateTaskRequest,
  CredentialList,
  DeleteBrowserResponse,
  DesktopAuthCallbackParams,
  DesktopAuthCallbackQuery,
  DesktopAuthCallbackResponse,
  DesktopAuthStartResponse,
  DriverActionResponse,
  ExportCookiesResponse,
  HealthResponse,
  ImportCookiesRequest,
  ImportCookiesResponse,
  ImportCsvPayload,
  ImportCsvResponse,
  ListBrowsersQuery,
  ListDriversResponse,
  ListProxiesQuery,
  ListTrashBrowsersQuery,
  MoveBrowserRequest,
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
  SecretOpResult,
  SecretStoreStatus,
  SetDefaultBrowserResponse,
  SetSecretRequest,
  SideloadExtensionPayload,
  SideloadExtensionResponse,
  StartBrowserSessionRequest,
  StartBrowserSessionResponse,
  StopBrowserResponse,
  SwitchWorkspaceResponse,
  SyncBrowserResponse,
  SystemMetricsResponse,
  SystemResponse,
  TaskMutationCountResponse,
  TaskRecord,
  UnbindBrowserResponse,
  UpdateAppSettingsRequest,
  UpdateBrowserRequest,
  UpdateBrowserResponse,
  WorkspaceListResponse,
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
          ...(init?.body !== undefined ? { body: init.body } : {}),
          ...(hasHeaders ? { headers: headersRecord } : {}),
          ...(init?.signal ? { signal: init.signal } : {}),
        });

    let data: unknown;
    const signal = init?.signal;
    if (signal) {
      data = await new Promise<unknown>((resolve, reject) => {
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
          (err) => {
            signal.removeEventListener('abort', onAbort);
            reject(err);
          },
        );
      });
    } else {
      data = await invokePromise;
    }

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

    auth: {
      desktopCallback: (payload: DesktopAuthCallbackParams) =>
        request<DesktopAuthCallbackResponse>('/api/v1/auth/callback', {
          body: JSON.stringify(payload),
          method: 'POST',
        }),

      desktopCallbackQuery: (query?: DesktopAuthCallbackQuery) =>
        request<DesktopAuthCallbackResponse>(
          `/api/v1/auth/callback${buildQuery(query ?? undefined)}`,
          { method: 'GET' },
        ),
    },

    browsers: {
      autoDetect: () =>
        request<BrowserResponse[]>('/api/v1/browsers/auto-detect', {
          method: 'POST',
        }),

      batchDelete: (body: BatchDeleteBrowsersRequest) =>
        request<BatchDeleteBrowsersResponse>('/api/v1/browsers/batch/delete', {
          body: JSON.stringify(body),
          method: 'POST',
        }),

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
        install: (version: string) =>
          request<DriverActionResponse>(
            `/api/v1/browsers/drivers/${encodeURIComponent(version)}/install`,
            { method: 'POST' },
          ),

        list: () =>
          request<ListDriversResponse>('/api/v1/browsers/drivers', {
            method: 'GET',
          }),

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

      exportCookies: (id: string, format: 'json' | 'netscape' = 'json') =>
        request<ExportCookiesResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/cookies${buildQuery({ format })}`,
          { method: 'GET' },
        ),

      forceUnlock: (id: string) =>
        request<SystemResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/unlock`,
          { method: 'POST' },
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

      inspectStealth: (
        id: string,
        target: 'browserscan' | 'iphey' | 'sannysoft' = 'iphey',
      ) =>
        request<StartBrowserSessionResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/inspect`,
          {
            body: JSON.stringify({ target }),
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

      listPresets: () =>
        request<BrowserPresetItem[]>('/api/v1/browsers/presets', {
          method: 'GET',
        }),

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

      startSession: (id: string, body: StartBrowserSessionRequest = {}) =>
        request<StartBrowserSessionResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/session`,
          {
            body: JSON.stringify(body),
            method: 'POST',
          },
          30_000,
        ),

      stopSession: (id: string, force?: boolean) =>
        request<StopBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/session${buildQuery(
            force === undefined ? undefined : { force },
          )}`,
          { method: 'DELETE' },
        ),

      syncSnapshot: (id: string, direction: 'pull' | 'push' = 'push') =>
        request<SyncBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/sync`,
          {
            body: JSON.stringify({ direction }),
            method: 'POST',
          },
        ),

      unbind: (id: string) =>
        request<UnbindBrowserResponse>(
          `/api/v1/browsers/${encodeURIComponent(id)}/unbind`,
          { method: 'POST' },
        ),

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

        pull: () =>
          request<SecretOpResult>('/api/v1/secrets/credentials/pull', {
            method: 'POST',
          }),

        push: () =>
          request<SecretOpResult>('/api/v1/secrets/credentials/push', {
            method: 'POST',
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

      rotateWorkspaceKeys: () =>
        request<SecretOpResult>('/api/v1/secrets/workspace-keys/rotate', {
          method: 'POST',
        }),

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

      cloud: {
        authStart: () =>
          request<DesktopAuthStartResponse>('/api/v1/system/cloud/auth/start', {
            method: 'POST',
          }),

        login: (body: CloudLoginRequest) =>
          request<CloudLoginResponse>('/api/v1/system/cloud/login', {
            body: JSON.stringify(body),
            method: 'POST',
          }),

        logout: () =>
          request<CloudLogoutResponse>('/api/v1/system/cloud/logout', {
            method: 'POST',
          }),

        status: () =>
          request<CloudStatusResponse>('/api/v1/system/cloud/status', {
            method: 'GET',
          }),

        sync: () =>
          request<CloudSyncResponse>('/api/v1/system/cloud/sync', {
            method: 'POST',
          }),
      },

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

      processOutput: (runId: string, afterSeq = 0) =>
        request<ProcessOutputPage>(
          `/api/v1/system/processes/${encodeURIComponent(runId)}/output?afterSeq=${afterSeq}`,
          { method: 'GET' },
        ),

      settings: {
        get: () =>
          request<AppSettings>('/api/v1/system/settings', { method: 'GET' }),

        patch: (body: UpdateAppSettingsRequest) =>
          request<AppSettings>('/api/v1/system/settings', {
            body: JSON.stringify(body),
            method: 'PATCH',
          }),

        update: (body: AppSettings) =>
          request<AppSettings>('/api/v1/system/settings', {
            body: JSON.stringify(body),
            method: 'PUT',
          }),
      },

      stopProcess: (runId: string) =>
        request<ProcessSummary>(
          `/api/v1/system/processes/${encodeURIComponent(runId)}`,
          { method: 'DELETE' },
        ),

      switchWorkspace: (target: string) =>
        request<SwitchWorkspaceResponse>('/api/v1/system/workspaces/switch', {
          body: JSON.stringify({ target }),
          method: 'POST',
        }),

      workspaces: () =>
        request<WorkspaceListResponse>('/api/v1/system/workspaces', {
          method: 'GET',
        }),
    },
  };
}

export type OperonClient = ReturnType<typeof createOperonClient>;

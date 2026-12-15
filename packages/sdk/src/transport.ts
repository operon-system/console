export const DEFAULT_GATEWAY_URL = 'http://127.0.0.1:8765';

export type GatewayEndpointInvoker = (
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
 * Adapts a host `(endpoint, options?) => Promise<unknown>` invoker (such as `KernelApiContext.localGatewayFetch`)
 * to standard `fetch` so micro-apps share `createOperonClient` without losing test mocks.
 */
export function createGatewayEndpointFetch(
  invoke: GatewayEndpointInvoker,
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

export function buildQuery(params?: Record<string, unknown>): string {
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

export type OperonRequestFn = <T>(
  path: string,
  init?: RequestInit,
  overrideTimeoutMs?: number,
) => Promise<T>;

export function createSdkRequest(options: OperonClientOptions = {}): {
  baseUrl: string;
  request: OperonRequestFn;
} {
  const baseUrl = (options.baseUrl || DEFAULT_GATEWAY_URL).replace(/\/+$/, '');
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

  return { baseUrl, request };
}

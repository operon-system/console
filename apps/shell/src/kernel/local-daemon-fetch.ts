import type { DaemonFetchOptions } from '@operon/kernel';

import { KernelApiError } from '@operon/kernel';
import { resolveClientHeaders } from '@operon/sdk';

import { captureError } from '#/utils/bugsink';

import {
  clearStoredWebDaemonToken,
  getDaemonToken,
  refreshDaemonToken,
  setDaemonAuthRequired,
} from './daemon-token';

/**
 * Shared Host Shell fetcher for loopback Operon daemon HTTP endpoints.
 * Injects the ephemeral daemon token, retries once on 401 token rotation,
 * attaches explicit `KernelApiError` context, and reports 5xx/network failures.
 */
export async function localDaemonFetch<T = unknown>(
  endpoint: string,
  options?: DaemonFetchOptions,
  daemonPort = 8765,
): Promise<T> {
  const { silent, ...fetchOptions } = options ?? {};
  const method = fetchOptions.method || 'GET';
  const url = endpoint.startsWith('http')
    ? endpoint
    : `http://127.0.0.1:${daemonPort}${endpoint}`;

  const execute = async (token?: string) => {
    const headers = await resolveClientHeaders(
      undefined,
      token,
      fetchOptions.headers,
      fetchOptions.body !== undefined,
    );
    return fetch(url, {
      ...fetchOptions,
      ...(headers ? { headers } : {}),
    });
  };

  let res: Response;
  try {
    const initialToken = await getDaemonToken();
    res = await execute(initialToken);
    if (res.status === 401) {
      clearStoredWebDaemonToken();
      const renewed = await refreshDaemonToken();
      if (renewed && renewed !== initialToken) {
        res = await execute(renewed);
      }
    }
  } catch (error) {
    const msg =
      error instanceof Error && error.message
        ? error.message
        : 'Local daemon request failed';
    const apiError = new KernelApiError(msg, 0, {
      cause: error,
      endpoint,
      method,
      scope: 'daemon',
      silent,
    });
    if (!silent && !(error instanceof Error && error.name === 'AbortError')) {
      captureError(apiError, {
        endpoint,
        method,
        phase: 'daemon_network',
      });
    }
    throw apiError;
  }

  if (!res.ok) {
    if (res.status === 401) {
      setDaemonAuthRequired(true);
    }
    const err = await res.json().catch(() => ({}));
    const msg =
      err?.message || err?.error || `Local daemon error: ${res.status}`;
    const apiError = new KernelApiError(msg, res.status, {
      code: err?.code,
      details: err?.details,
      endpoint,
      method,
      scope: 'daemon',
      silent,
    });
    if (!silent && res.status >= 500) {
      captureError(apiError, {
        code: err?.code,
        endpoint,
        method,
        phase: 'daemon_http',
        status: res.status,
      });
    }
    throw apiError;
  }

  setDaemonAuthRequired(false);

  if (res.status === 204) {
    return undefined as T;
  }
  if (typeof res.text === 'function') {
    const raw = await res.text();
    return (raw ? JSON.parse(raw) : undefined) as T;
  }
  if (typeof res.json === 'function') {
    return (await res.json()) as T;
  }
  return undefined as T;
}

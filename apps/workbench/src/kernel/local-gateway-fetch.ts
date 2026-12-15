import type { GatewayFetchOptions } from '@operon/kernel';

import { KernelApiError } from '@operon/kernel';
import { resolveClientHeaders } from '@operon/sdk';

import { captureError } from '#/utils/error-handler';

import {
  clearStoredWebGatewayToken,
  getGatewayToken,
  refreshGatewayToken,
  setGatewayAuthRequired,
} from './gateway-token';

/**
 * Shared Host Shell fetcher for loopback Operon gateway HTTP endpoints.
 * Injects the ephemeral gateway token, retries once on 401 token rotation,
 * attaches explicit `KernelApiError` context, and reports 5xx/network failures.
 */
export async function localGatewayFetch<T = unknown>(
  endpoint: string,
  options?: GatewayFetchOptions,
  gatewayPort = 8765,
): Promise<T> {
  const { silent, ...fetchOptions } = options ?? {};
  const method = fetchOptions.method || 'GET';
  const url = endpoint.startsWith('http')
    ? endpoint
    : `http://127.0.0.1:${gatewayPort}${endpoint}`;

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
    const initialToken = await getGatewayToken();
    res = await execute(initialToken);
    if (res.status === 401) {
      clearStoredWebGatewayToken();
      const renewed = await refreshGatewayToken();
      if (renewed && renewed !== initialToken) {
        res = await execute(renewed);
      }
    }
  } catch (error) {
    const msg =
      error instanceof Error && error.message
        ? error.message
        : 'Local gateway request failed';
    const apiError = new KernelApiError(msg, 0, {
      cause: error,
      endpoint,
      method,
      scope: 'gateway',
      silent,
    });
    if (!silent && !(error instanceof Error && error.name === 'AbortError')) {
      captureError(apiError, {
        endpoint,
        method,
        phase: 'gateway_network',
      });
    }
    throw apiError;
  }

  if (!res.ok) {
    if (res.status === 401) {
      setGatewayAuthRequired(true);
    }
    const err = await res.json().catch(() => ({}));
    const msg =
      err?.message || err?.error || `Local gateway error: ${res.status}`;
    const apiError = new KernelApiError(msg, res.status, {
      code: err?.code,
      details: err?.details,
      endpoint,
      method,
      scope: 'gateway',
      silent,
    });
    if (!silent && res.status >= 500) {
      captureError(apiError, {
        code: err?.code,
        endpoint,
        method,
        phase: 'gateway_http',
        status: res.status,
      });
    }
    throw apiError;
  }

  setGatewayAuthRequired(false);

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

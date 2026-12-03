import type { OperonClient } from '@operon/sdk';

import type { KernelApiContext } from './types';

import { createDaemonEndpointFetch, createOperonClient } from '@operon/sdk';

/**
 * Creates a typed Operon daemon SDK client backed by the host kernel's
 * loopback fetcher (`api.localDaemonFetch`).
 */
export function createKernelDaemonClient(
  api: Pick<KernelApiContext, 'daemonPort' | 'localDaemonFetch'>,
): OperonClient {
  return createOperonClient({
    baseUrl: `http://127.0.0.1:${api.daemonPort}`,
    fetch: createDaemonEndpointFetch(api.localDaemonFetch),
  });
}

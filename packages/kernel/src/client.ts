import type {
  ChatRecallMatch,
  OperonClient,
  SkillRecord,
  SkillSummary,
  WorkspaceMemoryListResponse,
  WorkspaceMemoryRecord,
} from '@operon/sdk';

import type { KernelApiContext } from './types';

import { createGatewayEndpointFetch, createOperonClient } from '@operon/sdk';

export type {
  ChatRecallMatch,
  SkillRecord,
  SkillSummary,
  WorkspaceMemoryListResponse,
  WorkspaceMemoryRecord,
};

/**
 * Creates a typed Operon gateway SDK client backed by the host kernel's
 * loopback fetcher (`api.localGatewayFetch`).
 */
export function createKernelGatewayClient(
  api: Pick<KernelApiContext, 'gatewayPort' | 'localGatewayFetch'>,
): OperonClient {
  return createOperonClient({
    baseUrl: `http://127.0.0.1:${api.gatewayPort}`,
    fetch: createGatewayEndpointFetch(api.localGatewayFetch),
  });
}

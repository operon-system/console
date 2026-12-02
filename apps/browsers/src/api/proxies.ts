import type { KernelApiContext } from '@operon/kernel';
import type {
  BatchImportProxiesResponse,
  CreateProxyRequest,
  ProxyResponse,
} from '@operon/sdk';

import { createDaemonEndpointFetch, createOperonClient } from '@operon/sdk';

export type PoolProxyRecord = ProxyResponse;
export type CreatePoolProxyInput = CreateProxyRequest;
export type BatchImportProxiesResult = BatchImportProxiesResponse;

export function createProxyApi(api: KernelApiContext) {
  const client = createOperonClient({
    baseUrl: `http://127.0.0.1:${api.daemonPort}`,
    fetch: createDaemonEndpointFetch(api.localDaemonFetch),
  });

  return {
    batchImport: (
      rawLines: string,
      workspaceId?: string,
      defaultProtocol = 'socks5',
    ) =>
      client.proxies.batchImport({
        defaultProtocol,
        rawLines,
        workspaceId,
      }),

    create: (input: CreatePoolProxyInput) => client.proxies.create(input),

    list: (
      params: {
        scope?: 'all' | 'workspace';
        search?: string;
        workspaceId?: string;
      } = {},
    ) =>
      client.proxies.list({
        workspaceId: params.workspaceId,
        scope: params.scope,
        search: params.search?.trim() || undefined,
      }),

    probe: (id: string) => client.proxies.probe(id),

    remove: (id: string) => client.proxies.remove(id),
  };
}

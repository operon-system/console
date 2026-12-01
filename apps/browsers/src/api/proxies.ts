import type { KernelApiContext } from '@operon/kernel';

export interface PoolProxyRecord {
  countryCode?: null | string;
  createdAt: string;
  displayUri: string;
  hasPassword: boolean;
  host: string;
  id: string;
  isActive: boolean;
  latencyMs?: null | number;
  name?: null | string;
  port: number;
  protocol: string;
  status: string;
  tags: string[];
  updatedAt: string;
  username?: null | string;
  workspaceId: string;
}

export interface CreatePoolProxyInput {
  host?: string;
  name?: string;
  password?: string;
  port?: number;
  protocol?: string;
  tags?: string[];
  uri?: string;
  username?: string;
  workspaceId?: string;
}

export interface BatchImportProxiesResult {
  imported: number;
  items: PoolProxyRecord[];
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function createProxyApi(api: KernelApiContext) {
  return {
    batchImport: (
      rawLines: string,
      workspaceId?: string,
      defaultProtocol = 'socks5',
    ) =>
      api.localDaemonFetch<BatchImportProxiesResult>(
        '/api/v1/proxies/batch-import',
        {
          body: JSON.stringify({
            defaultProtocol,
            rawLines,
            workspaceId,
          }),
          headers: JSON_HEADERS,
          method: 'POST',
        },
      ),

    create: (input: CreatePoolProxyInput) =>
      api.localDaemonFetch<PoolProxyRecord>('/api/v1/proxies', {
        body: JSON.stringify(input),
        headers: JSON_HEADERS,
        method: 'POST',
      }),

    list: (
      params: {
        scope?: 'all' | 'workspace';
        search?: string;
        workspaceId?: string;
      } = {},
    ) => {
      const qs = new URLSearchParams();
      if (params.workspaceId) qs.set('workspaceId', params.workspaceId);
      if (params.scope) qs.set('scope', params.scope);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return api.localDaemonFetch<PoolProxyRecord[]>(
        `/api/v1/proxies${suffix}`,
      );
    },

    probe: (id: string) =>
      api.localDaemonFetch<PoolProxyRecord>(
        `/api/v1/proxies/${encodeURIComponent(id)}/probe`,
        { method: 'POST' },
      ),

    remove: (id: string) =>
      api.localDaemonFetch<{ message: string; success: boolean }>(
        `/api/v1/proxies/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      ),
  };
}

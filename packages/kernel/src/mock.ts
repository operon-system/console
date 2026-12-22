import type { KernelContext, KernelWorkspaceRecord } from './types';

import { reactive } from 'vue';

import { KernelApiError } from './errors';
import { registerGatewayTokenResolver } from './gateway-events';

/**
 * Creates a mock Kernel Context for standalone micro-app development and testing.
 */
export function createMockKernel(
  overrides?: Partial<KernelContext>,
): KernelContext {
  const defaultGatewayPort = 8765;
  let devTokenPromise: null | Promise<null | string> = null;

  async function resolveDevToken(): Promise<null | string> {
    if (overrides?.auth?.accessToken) {
      return overrides.auth.accessToken;
    }
    if (typeof window === 'undefined') {
      return null;
    }
    if (!devTokenPromise) {
      devTokenPromise = fetch('/__operon/gateway-token', {
        cache: 'no-store',
      })
        .then(async (res) => {
          if (!res.ok) return null;
          const data = (await res.json().catch(() => null)) as null | {
            token?: null | string;
          };
          return data?.token?.trim() || null;
        })
        .catch(() => null);
    }
    return devTokenPromise;
  }

  registerGatewayTokenResolver(async () => {
    const token = await resolveDevToken();
    return token ?? undefined;
  });

  const localGatewayFetch = async <T = unknown>(
    endpoint: string,
    options?: RequestInit & { silent?: boolean },
  ) => {
    const method = options?.method || 'GET';
    const url = endpoint.startsWith('http')
      ? endpoint
      : `http://127.0.0.1:${defaultGatewayPort}${endpoint}`;
    const headers = new Headers(options?.headers);
    if (!headers.has('Authorization')) {
      const token = await resolveDevToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }
    let res: Response;
    try {
      res = await fetch(url, { ...options, headers });
    } catch (error) {
      throw new KernelApiError(
        error instanceof Error && error.message
          ? error.message
          : 'Local gateway request failed',
        0,
        {
          cause: error,
          endpoint,
          method,
          scope: 'gateway',
          silent: options?.silent,
        },
      );
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg =
        err?.message ||
        err?.error ||
        `Local gateway responded with HTTP ${res.status}`;
      throw new KernelApiError(msg, res.status, {
        code: err?.code,
        details: err?.details,
        endpoint,
        method,
        scope: 'gateway',
        silent: options?.silent,
      });
    }
    if (res.status === 204) {
      return undefined as T;
    }
    const raw = await res.text();
    return (raw ? JSON.parse(raw) : undefined) as T;
  };

  const auth = reactive({
    accessToken: null as null | string,
    userId: 'local-operator',
    workspaceId: null as null | string,
    roles: ['local_operator'],
    isSuperadmin: false,
    username: 'operator',
    ...overrides?.auth,
  });

  const fallbackWorkspace: KernelWorkspaceRecord = {
    avatarUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdBy: 'local',
    id: 'local-default',
    isDefault: true,
    name: 'Local Workspace',
    slug: 'local',
    status: 'active',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  let refreshPromise: null | Promise<KernelWorkspaceRecord[]> = null;

  const refreshWorkspaces = async (
    force = false,
  ): Promise<KernelWorkspaceRecord[]> => {
    if (refreshPromise && !force) {
      return refreshPromise;
    }
    const run = (async () => {
      const token = await resolveDevToken();
      if (!token) {
        return workspace.items;
      }
      workspace.isLoading = true;
      try {
        const data = await localGatewayFetch<{
          activeWorkspaceId?: null | string;
          items?: KernelWorkspaceRecord[];
        }>('/api/v1/system/workspaces', { silent: true });
        const items = Array.isArray(data?.items) ? data.items : [];
        if (items.length > 0) {
          workspace.items = items;
          const active =
            items.find((item) => item.id === data?.activeWorkspaceId) ??
            items[0];
          if (active) {
            workspace.activeId = active.id;
            workspace.activeName = active.name;
            workspace.activeSlug = active.slug;
            auth.workspaceId = active.id;
          }
        }
        return workspace.items;
      } catch {
        return workspace.items;
      } finally {
        workspace.isLoading = false;
        refreshPromise = null;
      }
    })();
    refreshPromise = run;
    return run;
  };

  const workspace = reactive({
    activeId: fallbackWorkspace.id,
    activeName: fallbackWorkspace.name as null | string,
    activeSlug: fallbackWorkspace.slug as null | string,
    isLoading: false,
    items: [fallbackWorkspace] as KernelWorkspaceRecord[],
    refresh: refreshWorkspaces,
    switchWorkspace: (id: string) => {
      const target = workspace.items.find((item) => item.id === id);
      workspace.activeId = id;
      workspace.activeName = target?.name ?? workspace.activeName;
      workspace.activeSlug = target?.slug ?? workspace.activeSlug;
      auth.workspaceId = id;
      void localGatewayFetch('/api/v1/system/workspaces/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: id }),
        silent: true,
      }).catch(() => {});
    },
    ...overrides?.workspace,
  });

  if (typeof window !== 'undefined' && !overrides?.workspace?.activeId) {
    void refreshWorkspaces();
  }

  let mockProfile = {
    avatarUrl: '',
    bio: '',
    email: 'operator@local.operon',
    fullName: 'Local Operator',
    roles: [...auth.roles],
    userId: auth.userId || 'local-operator',
    username: auth.username || 'operator',
  };

  const account = overrides?.account ?? {
    capabilities: {
      authForms: false,
      passwordChange: false,
      passwordReset: false,
      profileEdit: true,
    },
    getProfile: async () => ({ ...mockProfile }),
    isAuthenticated: true,
    updateProfile: async (input) => {
      mockProfile = {
        ...mockProfile,
        ...(input.avatarUrl === undefined
          ? {}
          : { avatarUrl: input.avatarUrl }),
        ...(input.bio === undefined ? {} : { bio: input.bio }),
        ...(input.fullName === undefined ? {} : { fullName: input.fullName }),
      };
    },
  };

  return {
    account,
    auth,
    api: {
      gatewayPort: defaultGatewayPort,
      localGatewayFetch,
      ...overrides?.api,
    },
    events: {
      notify: (type, message) => {
        console.warn(
          `[MockKernel Notification - ${type.toUpperCase()}]: ${message}`,
        );
      },
      navigate: (path) => {
        console.warn(`[MockKernel Navigate]: ${path}`);
      },
      ...overrides?.events,
    },
    notifications: {
      platform: 'web',
      push: async (payload) => {
        console.warn(
          `[MockKernel Push - ${(payload.severity ?? 'info').toUpperCase()}]: ${payload.title}`,
          payload.body ?? '',
        );
      },
      getPermission: async () => 'default',
      requestPermission: async () => 'default',
      ...overrides?.notifications,
    },
    workspace,
  };
}

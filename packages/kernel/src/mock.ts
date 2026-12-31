import type { KernelContext, KernelWorkspaceRecord } from './types';

import { reactive } from 'vue';

import { KernelApiError } from './errors';
import { registerGatewayTokenResolver } from './gateway-events';
import { isLoopbackBaseUrl, resolveGatewayBaseUrl } from './gateway-nodes';
import { isLoopbackHost } from './web-gateway-token';

export interface MockKernelOptions {
  /** Called when the local gateway returns HTTP 401 so web UIs can trigger token pairing. */
  onUnauthorized?: () => void;
  /** Optional dynamic gateway origin provider (e.g. active node in multi-device web clients). */
  resolveBaseUrl?: () => string;
  /** Custom token provider (e.g. web sessionStorage token store on standalone remote apps). */
  resolveToken?: () => Promise<string | undefined> | string | undefined;
  /** Skip the eager workspace refresh on creation (useful for offline-only apps like Quiz). */
  skipInitialWorkspaceRefresh?: boolean;
}

/**
 * Creates a mock/standalone Kernel Context for micro-app development, tests,
 * and standalone web deployments (such as `quiz.tuquet.com` or `browser.tuquet.com`).
 */
export function createMockKernel(
  overrides?: Partial<KernelContext>,
  options?: MockKernelOptions,
): KernelContext {
  const defaultGatewayPort = 8765;
  const resolveTargetBaseUrl = () =>
    resolveGatewayBaseUrl(
      options?.resolveBaseUrl?.() ??
        overrides?.api?.gatewayBaseUrl ??
        overrides?.api?.gatewayPort ??
        defaultGatewayPort,
    );
  let devTokenPromise: null | Promise<null | string> = null;

  async function resolveDevToken(
    targetBaseUrl?: string,
  ): Promise<null | string> {
    if (options?.resolveToken) {
      const rawToken = await options.resolveToken();
      const provided = rawToken?.trim();
      if (provided) return provided;
    }
    if (overrides?.auth?.accessToken) {
      return overrides.auth.accessToken;
    }
    const effectiveTarget = targetBaseUrl ?? resolveTargetBaseUrl();
    if (
      typeof window === 'undefined' ||
      !isLoopbackHost() ||
      !isLoopbackBaseUrl(effectiveTarget)
    ) {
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
    fetchOptions?: RequestInit & { silent?: boolean },
  ) => {
    const method = fetchOptions?.method || 'GET';
    const targetBaseUrl = resolveTargetBaseUrl();
    const url = endpoint.startsWith('http')
      ? endpoint
      : `${targetBaseUrl}${endpoint}`;
    const headers = new Headers(fetchOptions?.headers);
    if (!headers.has('Authorization')) {
      const token = await resolveDevToken(targetBaseUrl);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }
    let res: Response;
    try {
      res = await fetch(url, { ...fetchOptions, headers });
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
          silent: fetchOptions?.silent,
        },
      );
    }
    if (!res.ok) {
      if (res.status === 401) {
        options?.onUnauthorized?.();
      }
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
        silent: fetchOptions?.silent,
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

  if (
    typeof window !== 'undefined' &&
    !overrides?.workspace?.activeId &&
    !options?.skipInitialWorkspaceRefresh
  ) {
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
      gatewayBaseUrl: resolveTargetBaseUrl(),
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
    standalone: overrides?.standalone ?? false,
    workspace,
  };
}

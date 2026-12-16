import type { KernelContext } from './types';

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

  return {
    auth: {
      accessToken: null,
      userId: 'local-operator',
      workspaceId: null,
      roles: ['local_operator'],
      isSuperadmin: false,
      username: 'operator',
      ...overrides?.auth,
    },
    api: {
      gatewayPort: defaultGatewayPort,
      localGatewayFetch: async <T = unknown>(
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
      },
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
    workspace: {
      activeId: '00000000-0000-4000-8000-000000000001',
      activeName: 'Local Workspace',
      activeSlug: 'local',
      isLoading: false,
      items: [
        {
          avatarUrl: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          createdBy: 'local',
          id: '00000000-0000-4000-8000-000000000001',
          isDefault: true,
          name: 'Local Workspace',
          slug: 'local',
          status: 'active',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      refresh: async () => [],
      switchWorkspace: (id: string) => {
        console.warn(`[MockKernel] switchWorkspace called: ${id}`);
      },
      ...overrides?.workspace,
    },
  };
}

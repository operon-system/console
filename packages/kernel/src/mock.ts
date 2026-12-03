import type { KernelContext } from './types';

import { KernelApiError } from './errors';

/**
 * Creates a mock Kernel Context for standalone micro-app development and testing.
 */
export function createMockKernel(
  overrides?: Partial<KernelContext>,
): KernelContext {
  const defaultDaemonPort = 8765;

  return {
    auth: {
      accessToken: null,
      hasCloudAuth: false,
      userId: 'local-operator',
      workspaceId: null,
      roles: ['local_operator'],
      isSuperadmin: false,
      username: 'operator',
      ...overrides?.auth,
    },
    api: {
      daemonPort: defaultDaemonPort,
      supabaseRequest: async <T = unknown>(path: string) => {
        console.warn(
          `[MockKernel] supabaseRequest called on path "${path}" without active cloud auth.`,
        );
        return [] as unknown as T;
      },
      localDaemonFetch: async <T = unknown>(
        endpoint: string,
        options?: RequestInit & { silent?: boolean },
      ) => {
        const method = options?.method || 'GET';
        const url = endpoint.startsWith('http')
          ? endpoint
          : `http://127.0.0.1:${defaultDaemonPort}${endpoint}`;
        let res: Response;
        try {
          res = await fetch(url, options);
        } catch (error) {
          throw new KernelApiError(
            error instanceof Error && error.message
              ? error.message
              : 'Local daemon request failed',
            0,
            {
              cause: error,
              endpoint,
              method,
              scope: 'daemon',
              silent: options?.silent,
            },
          );
        }
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg =
            err?.message ||
            err?.error ||
            `Local daemon responded with HTTP ${res.status}`;
          throw new KernelApiError(msg, res.status, {
            code: err?.code,
            details: err?.details,
            endpoint,
            method,
            scope: 'daemon',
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
      openLoginModal: () => {
        console.warn('[MockKernel] openLoginModal requested.');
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
      activeId: 'local-default',
      activeName: 'Local Workspace',
      activeSlug: 'local',
      isLoading: false,
      items: [
        {
          avatarUrl: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          createdBy: 'local',
          id: 'local-default',
          metadata: { plan: 'local' },
          name: 'Local Workspace',
          plan: 'local',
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

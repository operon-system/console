import { KernelApiError } from '@operon/kernel';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createHostKernel } from '../host-kernel';

const { mockCaptureError } = vi.hoisted(() => ({
  mockCaptureError: vi.fn(),
}));

vi.mock('#/api', () => ({
  getActiveWorkspaceId: vi.fn(() => 'local-default'),
}));

vi.mock('#/kernel/gateway-token', () => ({
  clearStoredWebGatewayToken: vi.fn(),
  getGatewayToken: vi.fn(async () => 'test-token'),
  refreshGatewayToken: vi.fn(async () => undefined),
  setGatewayAuthRequired: vi.fn(),
}));

vi.mock('#/store/notification', () => ({
  useNotificationStore: () => ({ push: vi.fn() }),
}));

vi.mock('#/store/workspace', () => ({
  useWorkspaceStore: () => ({ activeWorkspaceId: 'local-default' }),
}));

vi.mock('#/utils/error-handler', () => ({
  captureError: (...args: any[]) => mockCaptureError(...args),
}));

vi.mock('@operon/stores', () => ({
  useAccessStore: () => ({ accessToken: null }),
  useUserStore: () => ({ userInfo: null }),
}));

describe('localGatewayFetch explicit error handling & telemetry', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.restoreAllMocks();
    mockCaptureError.mockReset();
  });

  it('throws explicit KernelApiError for HTTP 401 without spamming telemetry', async () => {
    const kernel = createHostKernel();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        Response.json(
          {
            code: 'GATEWAY_UNAUTHORIZED',
            error: 'Unauthorized: valid local gateway token required',
          },
          { status: 401 },
        ),
      ),
    );

    await expect(
      kernel.api.localGatewayFetch('/api/v1/tasks'),
    ).rejects.toMatchObject({
      code: 'GATEWAY_UNAUTHORIZED',
      endpoint: '/api/v1/tasks',
      message: 'Unauthorized: valid local gateway token required',
      method: 'GET',
      scope: 'gateway',
      status: 401,
    });
    expect(mockCaptureError).not.toHaveBeenCalled();
  });

  it('captures HTTP 5xx errors in telemetry with explicit metadata', async () => {
    const kernel = createHostKernel();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        Response.json(
          {
            code: 'WORKER_CRASH',
            error: 'Gateway worker panicked',
          },
          { status: 503 },
        ),
      ),
    );

    await expect(
      kernel.api.localGatewayFetch('/api/v1/tasks', { method: 'POST' }),
    ).rejects.toBeInstanceOf(KernelApiError);

    expect(mockCaptureError).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'WORKER_CRASH',
        endpoint: '/api/v1/tasks',
        message: 'Gateway worker panicked',
        method: 'POST',
        scope: 'gateway',
        status: 503,
      }),
      {
        code: 'WORKER_CRASH',
        endpoint: '/api/v1/tasks',
        method: 'POST',
        phase: 'gateway_http',
        status: 503,
      },
    );
  });

  it('captures network fetch failures with original message and skips when silent is true', async () => {
    const kernel = createHostKernel();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(kernel.api.localGatewayFetch('/api/v1/tasks')).rejects.toThrow(
      'Failed to fetch',
    );
    expect(mockCaptureError).toHaveBeenCalledTimes(1);

    mockCaptureError.mockReset();
    await expect(
      kernel.api.localGatewayFetch('/api/v1/tasks', { silent: true }),
    ).rejects.toThrow('Failed to fetch');
    expect(mockCaptureError).not.toHaveBeenCalled();
  });
});

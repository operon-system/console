import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { parseDriverFailureMessage } from '../../composables/browser-action-helpers';
import { useBrowserDriversStore } from '../browser-drivers';
import { resetFallbackQueryClient } from '../query-client';

const mockFetch = vi.fn();
const mockPushNotification = vi.fn();
const mockNotify = vi.fn();

vi.mock('@operon/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@operon/kernel')>();
  return {
    ...actual,
    useKernel: () => ({
      api: {
        gatewayPort: 8765,
        localGatewayFetch: mockFetch,
      },
      events: {
        navigate: vi.fn(),
        notify: mockNotify,
      },
      notifications: {
        getPermission: vi.fn(),
        platform: 'web',
        push: mockPushNotification,
        requestPermission: vi.fn(),
      },
    }),
  };
});

describe('useBrowserDriversStore', () => {
  beforeEach(() => {
    resetFallbackQueryClient();
    setActivePinia(createPinia());
    vi.clearAllMocks();
    mockFetch.mockResolvedValue({ activeVersion: '148', releases: [] });
  });

  it('tracks downloading -> extracting -> ready progress and notifies on completion', () => {
    const store = useBrowserDriversStore();

    store.applyProgressEvent({
      downloadedBytes: 50_000_000,
      percent: 45,
      stage: 'downloading',
      totalBytes: 100_000_000,
      version: '148',
    });

    expect(store.driverProgress['148']).toEqual({
      downloadedBytes: 50_000_000,
      error: undefined,
      percent: 45,
      stage: 'downloading',
      totalBytes: 100_000_000,
    });

    store.applyProgressEvent({
      percent: 90,
      stage: 'extracting',
      version: '148',
    });

    expect(store.driverProgress['148']?.stage).toBe('extracting');
    expect(store.driverProgress['148']?.downloadedBytes).toBe(50_000_000);

    store.applyProgressEvent({
      percent: 100,
      stage: 'ready',
      version: '148',
    });

    expect(mockPushNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: ['in-app'],
        link: '/browsers?panel=drivers',
        severity: 'success',
      }),
    );
  });

  it('pushes download errors into kernel notifications once per error', () => {
    const store = useBrowserDriversStore();

    store.applyProgressEvent({
      error: 'HTTP 502 Bad Gateway',
      percent: 0,
      stage: 'error',
      version: '150',
    });

    expect(store.driverProgress['150']?.stage).toBe('error');
    expect(mockPushNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'HTTP 502 Bad Gateway',
        channels: ['in-app', 'toast'],
        link: '/browsers?panel=drivers',
        severity: 'error',
      }),
    );
  });

  it('calls DELETE endpoint when uninstalling a driver', async () => {
    const store = useBrowserDriversStore();
    await store.uninstallDriver('148.0.7778.215');

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v1/browsers/drivers/148.0.7778.215',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('re-hydrates activeDownloads progress on fetchDrivers and classifies version-not-found errors', async () => {
    mockFetch.mockResolvedValueOnce({
      activeDownloads: [
        {
          downloadedBytes: 25_000_000,
          percent: 42,
          stage: 'downloading',
          totalBytes: 100_000_000,
          version: '148.0.7778.215',
        },
      ],
      activeVersion: '148.0.7778.215',
      releases: [],
    });

    const store = useBrowserDriversStore();
    await store.fetchDrivers();

    expect(store.driverProgress['148.0.7778.215']).toEqual({
      downloadedBytes: 25_000_000,
      percent: 42,
      stage: 'downloading',
      totalBytes: 100_000_000,
    });

    expect(
      parseDriverFailureMessage('DRIVER_VERSION_NOT_FOUND: Missing 199.0'),
    ).toEqual({
      code: 'DRIVER_VERSION_NOT_FOUND',
      message: 'browsers.driver_err_version_not_found',
    });
  });
});

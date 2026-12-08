import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  addNetworkBreadcrumb,
  captureError,
  captureMessage,
  getLocalBreadcrumbs,
  initBugsink,
  isBugsinkReady,
  isTelemetryDisabled,
  sanitizeUrl,
} from '../bugsink';

describe('local error diagnostics utility (offline-first)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('sanitizeUrl', () => {
    it('redacts sensitive query parameters', () => {
      const url =
        'http://127.0.0.1:8765/api/v1/auth?access_token=secret123&refresh_token=refresh456&role=admin';
      const sanitized = sanitizeUrl(url);
      expect(sanitized).toContain('access_token=%5BREDACTED%5D');
      expect(sanitized).toContain('refresh_token=%5BREDACTED%5D');
      expect(sanitized).toContain('role=admin');
    });

    it('redacts apikey, password, and cccd parameters in relative paths', () => {
      const path =
        '/rest/v1/users?apikey=sb_secret&password=p1&cccd=001200000000&sort=asc';
      const sanitized = sanitizeUrl(path);
      expect(sanitized).toContain('apikey=%5BREDACTED%5D');
      expect(sanitized).toContain('password=%5BREDACTED%5D');
      expect(sanitized).toContain('cccd=%5BREDACTED%5D');
      expect(sanitized).toContain('sort=asc');
    });

    it('returns empty string for empty inputs', () => {
      expect(sanitizeUrl('')).toBe('');
    });
  });

  describe('addNetworkBreadcrumb', () => {
    it('records sanitized local breadcrumb with uppercase method', () => {
      const before = getLocalBreadcrumbs().length;
      addNetworkBreadcrumb({
        durationMs: 42,
        method: 'get',
        status: 200,
        url: '/api/v1/workspaces?key=secret_value&limit=10',
      });

      const last = getLocalBreadcrumbs().at(-1);
      expect(getLocalBreadcrumbs().length).toBeGreaterThanOrEqual(before);
      expect(last).toMatchObject({
        category: 'http',
        data: {
          duration_ms: 42,
          method: 'GET',
          status_code: 200,
          url: expect.stringContaining('key=%5BREDACTED%5D'),
        },
        level: 'info',
        type: 'http',
      });
    });

    it('sets level to warning for 4xx and 5xx statuses', () => {
      addNetworkBreadcrumb({
        durationMs: 120,
        method: 'post',
        status: 500,
        url: '/api/v1/browsers',
      });

      expect(getLocalBreadcrumbs().at(-1)?.level).toBe('warning');
    });
  });

  describe('offline telemetry guarantees', () => {
    it('keeps external telemetry disabled and deduplicates Error instances', () => {
      expect(isTelemetryDisabled({ enabled: true })).toBe(true);

      const dummyApp = { config: {}, use: vi.fn() } as any;
      initBugsink(dummyApp);
      expect(isBugsinkReady()).toBe(true);

      const err = new Error('Test unique error');
      const countBefore = getLocalBreadcrumbs().length;
      captureError(err, { test: 1 });
      captureError(err, { test: 2 });
      expect(getLocalBreadcrumbs().length).toBe(countBefore + 1);

      captureMessage('Notice message', 'warning', { foo: 'bar' });
      expect(getLocalBreadcrumbs().at(-1)).toMatchObject({
        data: { foo: 'bar' },
        level: 'warning',
        message: 'Notice message',
      });
    });
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';

import { assertValidEnvironment, validateEnvironment } from '../env-validator';

describe('env-validator (Offline-First)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('validates cleanly with default offline configuration', () => {
    const result = validateEnvironment();
    expect(result.errors).toEqual([]);
  });

  it('accepts valid VITE_DAEMON_PORT and VITE_DAEMON_URL overrides', () => {
    vi.stubEnv('VITE_DAEMON_PORT', '8765');
    vi.stubEnv('VITE_DAEMON_URL', 'http://127.0.0.1:8765');
    const result = validateEnvironment();
    expect(result.errors).toEqual([]);
  });

  it('fails fast when VITE_DAEMON_PORT is out of range', () => {
    vi.stubEnv('VITE_DAEMON_PORT', '80');
    const result = validateEnvironment();
    expect(result.errors[0]).toContain(
      'must be a valid port between 1024 and 65535',
    );
    expect(() => assertValidEnvironment()).toThrowError(
      /\[FATAL\] Environment validation failed/,
    );
  });

  it('fails fast on malformed VITE_DAEMON_URL', () => {
    vi.stubEnv('VITE_DAEMON_URL', 'invalid-url-domain');
    const result = validateEnvironment();
    expect(result.errors[0]).toContain('must be a valid HTTP/HTTPS URL');
  });
});

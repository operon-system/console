import { afterEach, describe, expect, it, vi } from 'vitest';

import { assertValidEnvironment, validateEnvironment } from '../env-validator';

describe('env-validator (Local-First)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('validates cleanly with default local configuration', () => {
    const result = validateEnvironment();
    expect(result.errors).toEqual([]);
  });

  it('accepts valid VITE_GATEWAY_PORT and VITE_GATEWAY_URL overrides', () => {
    vi.stubEnv('VITE_GATEWAY_PORT', '8765');
    vi.stubEnv('VITE_GATEWAY_URL', 'http://127.0.0.1:8765');
    const result = validateEnvironment();
    expect(result.errors).toEqual([]);
  });

  it('fails fast when VITE_GATEWAY_PORT is out of range', () => {
    vi.stubEnv('VITE_GATEWAY_PORT', '80');
    const result = validateEnvironment();
    expect(result.errors[0]).toContain(
      'must be a valid port between 1024 and 65535',
    );
    expect(() => assertValidEnvironment()).toThrowError(
      /\[FATAL\] Environment validation failed/,
    );
  });

  it('fails fast on malformed VITE_GATEWAY_URL', () => {
    vi.stubEnv('VITE_GATEWAY_URL', 'invalid-url-domain');
    const result = validateEnvironment();
    expect(result.errors[0]).toContain('must be a valid HTTP/HTTPS URL');
  });
});

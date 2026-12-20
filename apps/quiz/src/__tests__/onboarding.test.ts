import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  hasSeenOnboarding,
  markOnboardingSeen,
  ONBOARDING_STORAGE_KEY,
} from '../utils/onboarding';

describe('onboarding storage helper', () => {
  const storageMap = new Map<string, string>();

  beforeEach(() => {
    storageMap.clear();
    vi.stubGlobal('localStorage', {
      clear: () => storageMap.clear(),
      getItem: (key: string) => storageMap.get(key) ?? null,
      removeItem: (key: string) => {
        storageMap.delete(key);
      },
      setItem: (key: string, value: string) => {
        storageMap.set(key, String(value));
      },
    });
  });

  it('defaults to false and persists seen flag cleanly', () => {
    expect(hasSeenOnboarding()).toBe(false);
    markOnboardingSeen();
    expect(storageMap.get(ONBOARDING_STORAGE_KEY)).toBe('1');
    expect(hasSeenOnboarding()).toBe(true);
  });

  it('handles blocked or throwing localStorage without crashing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(hasSeenOnboarding()).toBe(false);
    expect(() => markOnboardingSeen()).not.toThrow();
  });
});

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { useAccessStore } from './access';

describe('useAccessStore lock screen hashing', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('stores a salted SHA-256 digest instead of plaintext password and verifies candidates', async () => {
    const store = useAccessStore();
    await store.lockScreen('s3cr3t-pass');

    expect(store.isLockScreen).toBe(true);
    expect(store.lockScreenPasswordHash).toBeDefined();
    expect(store.lockScreenPasswordHash).not.toContain('s3cr3t-pass');
    expect(store.lockScreenPasswordHash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/);

    await expect(store.verifyLockScreenPassword('s3cr3t-pass')).resolves.toBe(
      true,
    );
    await expect(store.verifyLockScreenPassword('wrong-pass')).resolves.toBe(
      false,
    );

    store.unlockScreen();
    expect(store.isLockScreen).toBe(false);
    expect(store.lockScreenPasswordHash).toBeUndefined();
    await expect(store.verifyLockScreenPassword('s3cr3t-pass')).resolves.toBe(
      false,
    );
  });
});

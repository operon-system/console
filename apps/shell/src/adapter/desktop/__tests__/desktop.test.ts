// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { showOpenDialog, showSaveDialog } from '../dialog';
import {
  closeWindow,
  isTauriEnvironment,
  isWindowMaximized,
  minimizeWindow,
  revealWindow,
  toggleMaximizeWindow,
} from '../index';
import { sendDesktopNotification } from '../notification';
import { getSecureItem, setSecureItem } from '../storage';
import { checkDesktopUpdate } from '../updater';

const memoryStore = new Map<string, string>();
const memoryStorage = {
  getItem: (key: string) => memoryStore.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memoryStore.set(key, String(value));
  },
  removeItem: (key: string) => {
    memoryStore.delete(key);
  },
  clear: () => {
    memoryStore.clear();
  },
};

Object.defineProperty(globalThis, 'localStorage', {
  value: memoryStorage,
  writable: true,
  configurable: true,
});

describe('desktop native adapter suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe('environment detection & window fallbacks', () => {
    it('detects standard non-Tauri environment correctly', () => {
      expect(isTauriEnvironment()).toBe(false);
    });

    it('safely handles window operations without throwing exceptions', async () => {
      await expect(minimizeWindow()).resolves.toBeUndefined();
      await expect(toggleMaximizeWindow()).resolves.toBe(false);
      await expect(closeWindow()).resolves.toBeUndefined();
      await expect(isWindowMaximized()).resolves.toBe(false);
      await expect(revealWindow()).resolves.toBeUndefined();
    });
  });

  describe('native adapters web fallbacks', () => {
    it('falls back safely for native notifications', async () => {
      const result = await sendDesktopNotification({
        title: 'Security Alert',
        body: 'Unauthorized access detected',
      });
      expect(typeof result).toBe('boolean');
    });

    it('returns null safely for native file dialogs', async () => {
      await expect(showSaveDialog()).resolves.toBeNull();
      await expect(showOpenDialog()).resolves.toBeNull();
    });

    it('persists and retrieves data via localStorage fallback', async () => {
      await setSecureItem('test_key', { role: 'operator', level: 5 });
      const stored = await getSecureItem<{ role: string; level: number }>(
        'test_key',
      );

      expect(stored).toEqual({ role: 'operator', level: 5 });

      const missing = await getSecureItem('non_existent', 'default-val');
      expect(missing).toBe('default-val');
    });

    it('handles desktop updater check safely', async () => {
      const status = await checkDesktopUpdate();
      expect(status.available).toBe(false);
    });
  });
});

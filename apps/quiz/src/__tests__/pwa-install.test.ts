import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  dismissInstallPrompt,
  INSTALL_DISMISS_KEY,
  INSTALL_DISMISS_TTL_MS,
  isInAppBrowser,
  isInstallDismissed,
  isIosDevice,
  isIosSafari,
  isStandaloneDisplayMode,
} from '../utils/pwa-install';

describe('pwa-install helpers', () => {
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

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects any iOS device including third-party browsers and in-app webviews', () => {
    const chromeIos =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.0.0 Mobile/15E148 Safari/604.1';
    const ipadDesktop =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.15';
    const android =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
    expect(isIosDevice(chromeIos, 5)).toBe(true);
    expect(isIosDevice(ipadDesktop, 5)).toBe(true);
    expect(isIosDevice(ipadDesktop, 0)).toBe(false);
    expect(isIosDevice(android, 5)).toBe(false);
  });

  it('detects iOS Safari including iPadOS desktop-mode user agent', () => {
    expect(
      isIosSafari(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
        5,
      ),
    ).toBe(true);

    expect(
      isIosSafari(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.15',
        5,
      ),
    ).toBe(true);

    // Desktop Mac has maxTouchPoints 0
    expect(
      isIosSafari(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.15',
        0,
      ),
    ).toBe(false);

    // Android Chrome
    expect(
      isIosSafari(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
        5,
      ),
    ).toBe(false);

    // Third-party iOS browsers
    expect(
      isIosSafari(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.0.0 Mobile/15E148 Safari/604.1',
        5,
      ),
    ).toBe(false);
    expect(
      isIosSafari(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/124.0 Mobile/15E148 Safari/605.15',
        5,
      ),
    ).toBe(false);
  });

  it('persists dismiss flag with a 7-day TTL and handles invalid/blocked storage', () => {
    const t0 = 1_700_000_000_000;
    expect(isInstallDismissed(t0)).toBe(false);

    dismissInstallPrompt(t0);
    expect(storageMap.get(INSTALL_DISMISS_KEY)).toBe(String(t0));
    expect(isInstallDismissed(t0 + 1000)).toBe(true);
    expect(isInstallDismissed(t0 + INSTALL_DISMISS_TTL_MS - 1)).toBe(true);
    expect(isInstallDismissed(t0 + INSTALL_DISMISS_TTL_MS)).toBe(false);

    // Corrupted or future value does not lock prompt forever
    storageMap.set(INSTALL_DISMISS_KEY, 'not-a-number');
    expect(isInstallDismissed(t0)).toBe(false);
    storageMap.set(INSTALL_DISMISS_KEY, String(t0 + 60_000));
    expect(isInstallDismissed(t0)).toBe(false);

    // Blocked localStorage never throws
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => dismissInstallPrompt(t0)).not.toThrow();
    expect(isInstallDismissed(t0)).toBe(false);
  });

  it('detects standalone installed mode via matchMedia or navigator.standalone', () => {
    const mockMediaWindow = {
      matchMedia: vi.fn(() => ({ matches: true })),
      navigator: {},
    } as unknown as Window;
    expect(isStandaloneDisplayMode(mockMediaWindow)).toBe(true);

    const mockIosWindow = {
      matchMedia: vi.fn(() => ({ matches: false })),
      navigator: { standalone: true },
    } as unknown as Window;
    expect(isStandaloneDisplayMode(mockIosWindow)).toBe(true);

    const mockBrowserWindow = {
      matchMedia: vi.fn(() => ({ matches: false })),
      navigator: { standalone: false },
    } as unknown as Window;
    expect(isStandaloneDisplayMode(mockBrowserWindow)).toBe(false);
  });

  it('detects Zalo/Facebook/Messenger in-app WebViews and excludes them from iOS Safari', () => {
    const zaloIosUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1 Zalo/24.04';
    const fbIosUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 [FBAN/FBIOS;FBAV/458.0.0.0]';
    const androidChromeUa =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

    expect(isInAppBrowser(zaloIosUa)).toBe(true);
    expect(isInAppBrowser(fbIosUa)).toBe(true);
    expect(isInAppBrowser(androidChromeUa)).toBe(false);
    expect(isIosSafari(zaloIosUa, 5)).toBe(false);
    expect(isIosSafari(fbIosUa, 5)).toBe(false);
  });
});

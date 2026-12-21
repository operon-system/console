export const INSTALL_DISMISS_KEY = 'operon-quiz-install-dismissed-at:v1';
export const INSTALL_DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

/** Returns true when running inside an already-installed standalone PWA window. */
export function isStandaloneDisplayMode(win?: Window): boolean {
  const target =
    win ?? (globalThis.window === undefined ? undefined : globalThis.window);
  if (!target) return false;

  const mediaStandalone =
    typeof target.matchMedia === 'function' &&
    target.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    (target.navigator as NavigatorWithStandalone | undefined)?.standalone ===
    true;
  return mediaStandalone || iosStandalone;
}

// cspell:ignore Zalo FBAN FBAV Bytedance
/** Detects embedded WebViews (Zalo, Facebook, Messenger, Instagram, TikTok) that block PWA install. */
export function isInAppBrowser(ua?: string): boolean {
  const userAgent = ua ?? globalThis.navigator?.userAgent ?? '';
  return /(Zalo|FBAN|FBAV|Messenger|Instagram|Line\/|Bytedance|musical_ly)/i.test(
    userAgent,
  );
}

/** Matches any iOS/iPadOS device user agent (iPhone, iPod, iPad, iPadOS desktop-mode), regardless of browser. */
export function isIosDevice(ua?: string, maxTouchPoints?: number): boolean {
  const nav = globalThis.navigator;
  const userAgent = ua ?? nav?.userAgent ?? '';
  const touchPoints = maxTouchPoints ?? nav?.maxTouchPoints ?? 0;
  return (
    /(iPhone|iPod|iPad)/i.test(userAgent) ||
    (/\bMacintosh\b/i.test(userAgent) && touchPoints > 1)
  );
}

/** Matches Safari on iPhone, iPod, iPad (including iPadOS desktop-mode UA), excluding third-party iOS browsers. */
export function isIosSafari(ua?: string, maxTouchPoints?: number): boolean {
  const nav = globalThis.navigator;
  const userAgent = ua ?? nav?.userAgent ?? '';
  const touchPoints = maxTouchPoints ?? nav?.maxTouchPoints ?? 0;

  if (isInAppBrowser(userAgent)) return false;
  if (!isIosDevice(userAgent, touchPoints)) return false;

  const isSafari = /Safari/i.test(userAgent);
  // cspell:ignore EdgiOS
  const isThirdPartyBrowser = /(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)/i.test(
    userAgent,
  );
  return isSafari && !isThirdPartyBrowser;
}

export function isInstallDismissed(nowMs: number = Date.now()): boolean {
  try {
    const raw = globalThis.localStorage.getItem(INSTALL_DISMISS_KEY);
    if (!raw) return false;
    const dismissedAt = Number(raw);
    if (!Number.isFinite(dismissedAt)) return false;
    return nowMs >= dismissedAt && nowMs - dismissedAt < INSTALL_DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function dismissInstallPrompt(nowMs: number = Date.now()): void {
  try {
    globalThis.localStorage.setItem(INSTALL_DISMISS_KEY, String(nowMs));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

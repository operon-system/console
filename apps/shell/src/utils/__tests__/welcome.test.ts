import { beforeEach, describe, expect, it } from 'vitest';

import {
  buildWelcomeLocation,
  clearWelcomeRedirect,
  hasDaemonSeen,
  hasPendingWelcomeRedirect,
  markDaemonSeen,
  resolveWelcomeRedirect,
  saveWelcomeRedirect,
  setShowWelcomeOnStartup,
  shouldRedirectOfflineVisitor,
} from '../welcome';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe('welcome daemon & redirect helpers', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: createMemoryStorage(),
    });
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      value: createMemoryStorage(),
    });
  });

  it('tracks whether the local Operon daemon was ever seen', () => {
    expect(hasDaemonSeen()).toBe(false);
    markDaemonSeen();
    expect(hasDaemonSeen()).toBe(true);
  });

  it('caches and resolves safe deep-link redirect paths across query & session cache', () => {
    expect(saveWelcomeRedirect('/browsers/index')).toBe('/browsers/index');
    expect(hasPendingWelcomeRedirect()).toBe(true);
    expect(resolveWelcomeRedirect(undefined, '/dashboard/overview')).toBe(
      '/browsers/index',
    );
    expect(resolveWelcomeRedirect('/workspaces', '/dashboard/overview')).toBe(
      '/workspaces',
    );

    clearWelcomeRedirect();
    expect(hasPendingWelcomeRedirect()).toBe(false);
    expect(resolveWelcomeRedirect(undefined, '/dashboard/overview')).toBe(
      '/dashboard/overview',
    );
  });

  it('ignores unsafe external redirects and builds clean /welcome locations', () => {
    expect(saveWelcomeRedirect('https://evil.example/phish')).toBeNull();
    expect(saveWelcomeRedirect('/welcome')).toBeNull();
    expect(saveWelcomeRedirect('/auth/login')).toBeNull();

    expect(buildWelcomeLocation('/dashboard/overview')).toEqual({
      path: '/welcome',
    });
    expect(buildWelcomeLocation('/browsers/index')).toEqual({
      path: '/welcome',
      query: { redirect: '/browsers/index' },
    });
  });

  it('skips welcome redirect for signed-in users or once dismissed/daemon-seen', () => {
    const base = {
      currentPath: '/dashboard/overview',
      daemonStatus: 'offline',
      isDesktop: false,
      isSignedIn: false,
    };

    expect(shouldRedirectOfflineVisitor(base)).toBe(true);
    expect(shouldRedirectOfflineVisitor({ ...base, isSignedIn: true })).toBe(
      false,
    );
    expect(shouldRedirectOfflineVisitor({ ...base, isDesktop: true })).toBe(
      false,
    );
    expect(
      shouldRedirectOfflineVisitor({ ...base, currentPath: '/auth/login' }),
    ).toBe(false);

    setShowWelcomeOnStartup(false);
    expect(shouldRedirectOfflineVisitor(base)).toBe(false);

    setShowWelcomeOnStartup(true);
    markDaemonSeen();
    expect(shouldRedirectOfflineVisitor(base)).toBe(false);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';

import {
  buildWelcomeLocation,
  clearWelcomeRedirect,
  hasGatewaySeen,
  hasPendingWelcomeRedirect,
  markGatewaySeen,
  resolveWelcomeRedirect,
  saveWelcomeRedirect,
  setShowWelcomeOnStartup,
  shouldRedirectUnreachableVisitor,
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

describe('welcome gateway & redirect helpers', () => {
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

  it('tracks whether the local Operon gateway was ever seen', () => {
    expect(hasGatewaySeen()).toBe(false);
    markGatewaySeen();
    expect(hasGatewaySeen()).toBe(true);
  });

  it('caches and resolves safe deep-link redirect paths across query & session cache', () => {
    expect(saveWelcomeRedirect('/browsers/index')).toBe('/browsers/index');
    expect(hasPendingWelcomeRedirect()).toBe(true);
    expect(resolveWelcomeRedirect(undefined, '/chat')).toBe('/browsers/index');
    expect(resolveWelcomeRedirect('/workspaces', '/chat')).toBe('/workspaces');

    clearWelcomeRedirect();
    expect(hasPendingWelcomeRedirect()).toBe(false);
    expect(resolveWelcomeRedirect(undefined, '/chat')).toBe('/chat');
  });

  it('ignores unsafe external redirects and builds clean /welcome locations', () => {
    expect(saveWelcomeRedirect('https://evil.example/phish')).toBeNull();
    expect(saveWelcomeRedirect('/welcome')).toBeNull();
    expect(saveWelcomeRedirect('/auth/login')).toBeNull();

    expect(buildWelcomeLocation('/chat')).toEqual({
      path: '/welcome',
    });
    expect(buildWelcomeLocation('/browsers/index')).toEqual({
      path: '/welcome',
      query: { redirect: '/browsers/index' },
    });
  });

  it('skips welcome redirect for signed-in users or once dismissed/gateway-seen', () => {
    const base = {
      currentPath: '/chat',
      gatewayStatus: 'unreachable',
      isDesktop: false,
      isSignedIn: false,
    };

    expect(shouldRedirectUnreachableVisitor(base)).toBe(true);
    expect(
      shouldRedirectUnreachableVisitor({ ...base, isSignedIn: true }),
    ).toBe(false);
    expect(shouldRedirectUnreachableVisitor({ ...base, isDesktop: true })).toBe(
      false,
    );
    expect(
      shouldRedirectUnreachableVisitor({ ...base, currentPath: '/auth/login' }),
    ).toBe(false);

    setShowWelcomeOnStartup(false);
    expect(shouldRedirectUnreachableVisitor(base)).toBe(false);

    setShowWelcomeOnStartup(true);
    markGatewaySeen();
    expect(shouldRedirectUnreachableVisitor(base)).toBe(false);
  });
});

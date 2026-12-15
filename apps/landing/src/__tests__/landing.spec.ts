import { createMemoryHistory, createRouter } from 'vue-router';

import { describe, expect, it } from 'vitest';

import { createLandingRoutes } from '../bootstrap';
import enLanding from '../locales/langs/en-US/landing.json';
import viLanding from '../locales/langs/vi-VN/landing.json';
import { detectClientOs, getPrioritizedOsList } from '../utils/platform';

describe('@operon/landing standalone routing', () => {
  it('resolves root, /landing, and fallback redirect cleanly for public deployment', () => {
    const routes = createLandingRoutes();
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    });

    expect(router.resolve('/').name).toBe('LandingHome');
    expect(router.resolve('/landing').name).toBe('LandingAlias');
    expect(routes.at(-1)).toEqual({
      path: '/:pathMatch(.*)*',
      redirect: '/',
    });
  });

  it('keeps en-US and vi-VN landing locales synchronized and free of em-dashes', () => {
    const enKeys = Object.keys(enLanding).toSorted();
    const viKeys = Object.keys(viLanding).toSorted();

    expect(viKeys).toEqual(enKeys);

    for (const key of enKeys) {
      const enVal = enLanding[key as keyof typeof enLanding];
      const viVal = viLanding[key as keyof typeof viLanding];

      expect(enVal.trim().length).toBeGreaterThan(0);
      expect(viVal.trim().length).toBeGreaterThan(0);
      expect(enVal).not.toContain('—');
      expect(viVal).not.toContain('—');
      expect(enVal).not.toContain(';');
      expect(viVal).not.toContain(';');
    }
  });

  it('detects Windows, macOS, and Linux platforms and prioritizes OS labels', () => {
    expect(detectClientOs({ uaDataPlatform: 'macOS' })).toBe('macos');
    expect(detectClientOs({ platform: 'Linux x86_64' })).toBe('linux');
    expect(detectClientOs({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)' })).toBe(
      'windows',
    );
    expect(getPrioritizedOsList('macos')).toBe('macOS · Windows · Linux');
    expect(getPrioritizedOsList('linux')).toBe('Linux · macOS · Windows');
  });
});

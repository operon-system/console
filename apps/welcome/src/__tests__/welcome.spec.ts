import { createMemoryHistory, createRouter } from 'vue-router';

import { describe, expect, it } from 'vitest';

import { createWelcomeRoutes } from '../bootstrap';
import enWelcome from '../locales/langs/en-US/welcome.json';
import viWelcome from '../locales/langs/vi-VN/welcome.json';

describe('@operon/welcome standalone routing', () => {
  it('resolves root, /welcome, and fallback redirect cleanly for public deployment', () => {
    const routes = createWelcomeRoutes();
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    });

    expect(router.resolve('/').name).toBe('WelcomeHome');
    expect(router.resolve('/welcome').name).toBe('WelcomeAlias');
    expect(routes.at(-1)).toEqual({
      path: '/:pathMatch(.*)*',
      redirect: '/',
    });
  });

  it('keeps en-US and vi-VN welcome locales synchronized and free of em-dashes', () => {
    const enKeys = Object.keys(enWelcome).toSorted();
    const viKeys = Object.keys(viWelcome).toSorted();

    expect(viKeys).toEqual(enKeys);

    for (const key of enKeys) {
      const enVal = enWelcome[key as keyof typeof enWelcome];
      const viVal = viWelcome[key as keyof typeof viWelcome];

      expect(enVal.trim().length).toBeGreaterThan(0);
      expect(viVal.trim().length).toBeGreaterThan(0);
      expect(enVal).not.toContain('—');
      expect(viVal).not.toContain('—');
      expect(enVal).not.toContain(';');
      expect(viVal).not.toContain(';');
    }
  });
});

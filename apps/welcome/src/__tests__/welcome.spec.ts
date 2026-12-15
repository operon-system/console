import { createMemoryHistory, createRouter } from 'vue-router';

import { describe, expect, it } from 'vitest';

import { createWelcomeRoutes } from '../bootstrap';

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
});

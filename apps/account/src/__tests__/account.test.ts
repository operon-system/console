import { describe, expect, it } from 'vitest';

import { resolveSafeReturnTo } from '../adapters/return-to';
import { createAccountManifest } from '../manifest';

describe('@operon/account helpers', () => {
  it('allows https *.tuquet.com and localhost return_to URLs only', () => {
    expect(resolveSafeReturnTo('https://store.tuquet.com/account')).toBe(
      'https://store.tuquet.com/account',
    );
    expect(resolveSafeReturnTo('https://tuquet.com/')).toBe(
      'https://tuquet.com/',
    );
    expect(resolveSafeReturnTo('http://localhost:5666/account')).toBe(
      'http://localhost:5666/account',
    );
    expect(resolveSafeReturnTo('http://evil.com/phish')).toBeNull();
    expect(resolveSafeReturnTo('https://tuquet.com.evil.com/')).toBeNull();
    expect(resolveSafeReturnTo('javascript:alert(1)')).toBeNull();
    expect(resolveSafeReturnTo('http://store.tuquet.com/account')).toBeNull();
  });

  it('supports Open/Closed extraTabs via createAccountManifest', () => {
    const manifest = createAccountManifest({
      extraTabs: [
        {
          external: true,
          href: 'https://store.tuquet.com/account',
          id: 'store-orders',
          label: 'Store Orders',
        },
      ],
    });
    const routes = manifest.routes((key) => key);
    expect(manifest.id).toBe('account');
    expect(manifest.defaultPath).toBe('index');
    expect(routes).toHaveLength(1);
    expect(routes[0]?.name).toBe('AccountIndex');
    expect(routes[0]?.props).toEqual({
      extraTabs: [
        {
          external: true,
          href: 'https://store.tuquet.com/account',
          id: 'store-orders',
          label: 'Store Orders',
        },
      ],
    });
  });
});

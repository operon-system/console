import { describe, expect, it } from 'vitest';

import {
  OPERON_ECOSYSTEM_APPS,
  OPERON_ECOSYSTEM_URLS,
} from '../domains/ecosystem';

describe('ecosystem registry constants', () => {
  it('defines unique canonical ecosystem app IDs and URLs', () => {
    const ids = OPERON_ECOSYSTEM_APPS.map((app) => app.id);
    expect(ids).toEqual(['browser', 'quiz', 'store']);
    expect(new Set(OPERON_ECOSYSTEM_APPS.map((app) => app.url)).size).toBe(3);
    expect(OPERON_ECOSYSTEM_APPS.find((app) => app.id === 'browser')?.url).toBe(
      OPERON_ECOSYSTEM_URLS.browser,
    );
    expect(OPERON_ECOSYSTEM_URLS.browser).toBe('https://browser.tuquet.com');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchIconsData } from '../icons';

describe('fetchIconsData retry and cleanup', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('clears PENDING_REQUESTS after a failed request so subsequent fetches retry', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Server Error', { status: 500 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ uncategorized: ['home', 'settings'] }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchIconsData('test-retry-prefix');
    expect(first).toEqual([]);

    const second = await fetchIconsData('test-retry-prefix');
    expect(second).toEqual([
      'test-retry-prefix:home',
      'test-retry-prefix:settings',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

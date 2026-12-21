import { MAX_PACK_BYTES } from '@operon/quiz-core';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchHubCatalog, fetchHubPack, isHubConfigured } from '../hub-client';

describe('hub-client', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('enforces https for non-localhost hub URLs and permits localhost http', () => {
    vi.stubEnv('VITE_QUIZ_HUB_KEY', 'anon-key');

    vi.stubEnv('VITE_QUIZ_HUB_URL', 'http://example.com');
    expect(isHubConfigured()).toBe(false);

    vi.stubEnv('VITE_QUIZ_HUB_URL', 'http://localhost:54321');
    expect(isHubConfigured()).toBe(true);

    vi.stubEnv('VITE_QUIZ_HUB_URL', 'http://127.0.0.1:54321');
    expect(isHubConfigured()).toBe(true);

    vi.stubEnv('VITE_QUIZ_HUB_URL', 'https://hub.example.com');
    expect(isHubConfigured()).toBe(true);
  });

  it('forwards AbortSignal and Supabase headers and formats HTTP errors', async () => {
    vi.stubEnv('VITE_QUIZ_HUB_URL', 'https://hub.example.com');
    vi.stubEnv('VITE_QUIZ_HUB_KEY', 'secret-anon');

    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        [
          {
            category: 'rust',
            description: 'd',
            difficulty: 'easy',
            id: 'p1',
            language: 'en',
            question_count: 1,
            title: 'Pack 1',
            updated_at: '2026-01-01T00:00:00.000Z',
            version: 1,
          },
        ],
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const catalog = await fetchHubCatalog(controller.signal);
    expect(catalog).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('https://hub.example.com/rest/v1/quiz_packs'),
      expect.objectContaining({
        headers: {
          apikey: 'secret-anon',
          Authorization: 'Bearer secret-anon',
        },
        signal: controller.signal,
      }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response('permission denied', { status: 403 }),
    );
    await expect(fetchHubCatalog()).rejects.toThrow(
      /HTTP 403: permission denied/,
    );
  });

  it('enforces response byte cap and UTF-8 pack question byte cap', async () => {
    vi.stubEnv('VITE_QUIZ_HUB_URL', 'https://hub.example.com');
    vi.stubEnv('VITE_QUIZ_HUB_KEY', 'anon');

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response('[]', {
        headers: { 'content-length': String(MAX_PACK_BYTES * 3) },
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchHubPack('big-pack')).rejects.toThrow(
      /maximum allowed size/i,
    );

    // Multi-byte UTF-8 text shorter in .length than MAX_PACK_BYTES but larger in UTF-8 bytes
    const multiByteText = 'ế'.repeat(160_000);
    fetchMock.mockResolvedValueOnce(
      Response.json(
        [
          {
            category: 'vi',
            description: 'd',
            difficulty: 'easy',
            id: 'utf8-pack',
            language: 'vi',
            question_count: 1,
            questions: [
              {
                correctIndices: [0],
                options: ['A', 'B'],
                question: multiByteText,
              },
            ],
            title: 'utf8',
            updated_at: '2026-01-01T00:00:00.000Z',
            version: 1,
          },
        ],
        { status: 200 },
      ),
    );
    await expect(fetchHubPack('utf8-pack')).rejects.toThrow(/too large/i);
  });
});

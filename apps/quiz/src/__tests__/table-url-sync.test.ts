import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';

import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';

import * as hubClient from '../hub-client';
import * as quizRepo from '../quiz-repo';
import { useQuizStore } from '../stores/quiz';
import {
  HUB_URL_FILTER_SCHEMA,
  LIBRARY_URL_FILTER_SCHEMA,
  mergeManagedQuery,
  parseQuizTableQuery,
  serializeQuizTableQuery,
  stripManagedQuizQuery,
} from '../utils/table-url-sync';
import QuizIndexView from '../views/index.vue';

describe('quiz table URL filter sync helpers', () => {
  it('parses, normalizes, and sanitizes Hub query params', () => {
    const parsed = parseQuizTableQuery(
      {
        category: 'Math, chinese, math',
        difficulty: 'HARD,invalid',
        lang: 'VI, en',
        learning: 'yes,nope',
        page: '3',
        period: 'month',
        q: '  redis  ',
        size: 'small,huge',
        sort: 'downloads:desc',
        state: 'available,bogus',
        tags: 'lop-7, __none__, hsk-3, lop-7',
      },
      HUB_URL_FILTER_SCHEMA,
    );

    expect(parsed).toEqual({
      currentPage: 3,
      downloadPeriod: 'month',
      filters: {
        category: ['chinese', 'math'],
        difficulty: ['hard'],
        language: ['en', 'vi'],
        learning: ['yes'],
        questionBucket: ['small'],
        state: ['available'],
        tags: ['__none__', 'hsk-3', 'lop-7'],
      },
      searchQuery: 'redis',
      sortField: 'downloads',
      sortOrder: 'desc',
    });
  });

  it('drops invalid sort/page/period values and falls back safely', () => {
    const parsed = parseQuizTableQuery(
      {
        page: '-2',
        period: 'century',
        sort: 'nonexistent:sideways',
      },
      HUB_URL_FILTER_SCHEMA,
    );

    expect(parsed.currentPage).toBe(1);
    expect(parsed.downloadPeriod).toBe('week');
    expect(parsed.sortField).toBeUndefined();
    expect(parsed.sortOrder).toBeUndefined();
  });

  it('serializes canonical query and omits defaults', () => {
    expect(
      serializeQuizTableQuery(
        {
          currentPage: 1,
          downloadPeriod: 'week',
          filters: { category: [], difficulty: [] },
          infiniteScroll: false,
          searchQuery: '   ',
          sortField: 'downloads',
          sortOrder: 'desc',
        },
        HUB_URL_FILTER_SCHEMA,
      ),
    ).toEqual({ sort: 'downloads:desc' });

    expect(
      serializeQuizTableQuery(
        {
          currentPage: 4,
          downloadPeriod: 'month',
          filters: {
            category: ['math'],
            questionBucket: ['large', 'small'],
          },
          infiniteScroll: true,
          searchQuery: 'ha noi',
          sortField: 'title',
          sortOrder: 'asc',
        },
        HUB_URL_FILTER_SCHEMA,
      ),
    ).toEqual({
      category: 'math',
      q: 'ha noi',
      size: 'large,small',
      sort: 'title:asc',
    });

    expect(
      serializeQuizTableQuery(
        {
          currentPage: 2,
          filters: { status: ['due_review'] },
          infiniteScroll: false,
          searchQuery: '',
          sortField: 'lastScorePct',
          sortOrder: 'asc',
        },
        LIBRARY_URL_FILTER_SCHEMA,
      ),
    ).toEqual({
      page: '2',
      sort: 'lastScorePct:asc',
      status: 'due_review',
    });
  });

  it('preserves unmanaged query params like pack when merging or stripping', () => {
    const merged = mergeManagedQuery(
      { category: 'math', pack: 'redis-deep-dive-vi', q: 'old' },
      { tags: 'lop-7' },
      HUB_URL_FILTER_SCHEMA.managedKeys,
    );
    expect(merged).toEqual({ pack: 'redis-deep-dive-vi', tags: 'lop-7' });

    const stripped = stripManagedQuizQuery(
      { category: 'math', pack: 'redis-deep-dive-vi', tab: 'learn' },
      ['tab'],
    );
    expect(stripped).toEqual({ pack: 'redis-deep-dive-vi' });
  });
});

describe('quizIndexView URL sync integration', () => {
  it('hydrates Hub filters/ranking from URL and keeps per-tab queries isolated', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore();

    vi.spyOn(store, 'fetchQuizzes').mockResolvedValue();
    vi.spyOn(store, 'loadInstalledPacks').mockResolvedValue([]);
    vi.spyOn(quizRepo, 'listInstalledPacks').mockResolvedValue([]);
    vi.spyOn(hubClient, 'isHubConfigured').mockReturnValue(true);
    vi.spyOn(hubClient, 'readCachedHubCatalog').mockResolvedValue(null);
    vi.spyOn(hubClient, 'fetchHubCatalog').mockResolvedValue([
      {
        category: 'math',
        description: 'Grade 7 math',
        difficulty: 'medium',
        downloads: { day: 1, month: 20, total: 20, week: 2, year: 20 },
        id: 'math-g7',
        language: 'vi',
        questionCount: 25,
        tags: ['lop-7'],
        title: 'So thuc Grade 7',
        updatedAt: '2026-12-20',
        version: 1,
      },
      {
        category: 'math',
        description: 'Grade 9 math',
        difficulty: 'hard',
        downloads: { day: 10, month: 100, total: 100, week: 50, year: 100 },
        id: 'math-g9',
        language: 'vi',
        questionCount: 30,
        tags: ['lop-9'],
        title: 'Can thuc Grade 9',
        updatedAt: '2026-12-21',
        version: 1,
      },
      {
        category: 'database',
        description: 'Redis internals',
        difficulty: 'hard',
        downloads: { day: 5, month: 50, total: 50, week: 25, year: 50 },
        id: 'redis-pack',
        language: 'vi',
        questionCount: 60,
        tags: ['redis'],
        title: 'Redis Internals Pack',
        updatedAt: '2026-12-22',
        version: 1,
      },
    ]);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/index' },
        {
          component: QuizIndexView,
          name: 'QuizHub',
          path: '/hub',
          props: { initialTab: 'hub' },
        },
      ],
    });
    await router.push(
      '/hub?category=math&tags=lop-7&sort=downloads:desc&period=month',
    );
    await router.isReady();

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () => h(QuizIndexView, { initialTab: 'hub' }),
    });
    setupOperonVxeTable(app);
    app.use(pinia);
    app.use(router);
    app.mount(host);

    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
    await nextTick();

    const text = host.textContent ?? '';
    expect(text).toContain('So thuc Grade 7');
    expect(text).not.toContain('Can thuc Grade 9');
    expect(text).not.toContain('Redis Internals Pack');
    expect(
      host.querySelector('[data-testid="hub-rank-trigger"]')?.textContent,
    ).toContain('Month');

    // Switch to Library tab -> should have clean URL without Hub query params
    const tabs = [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const libraryTab = tabs[0];
    const hubTab = tabs[1];
    expect(libraryTab).toBeDefined();
    expect(hubTab).toBeDefined();
    libraryTab?.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, button: 0 }),
    );
    libraryTab?.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
    await nextTick();

    expect(router.currentRoute.value.name).toBe('QuizIndex');
    expect(router.currentRoute.value.query).toEqual({});

    // Switch back to Hub tab -> Hub query params must be restored
    hubTab?.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, button: 0 }),
    );
    hubTab?.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
    await nextTick();

    expect(router.currentRoute.value.name).toBe('QuizHub');
    expect(router.currentRoute.value.query).toEqual({
      category: 'math',
      period: 'month',
      sort: 'downloads:desc',
      tags: 'lop-7',
    });

    app.unmount();
    host.remove();
    vi.restoreAllMocks();
  });
});

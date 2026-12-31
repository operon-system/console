import { mount } from '@vue/test-utils';
import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { setupOperonVxeTable } from '@operon/common-ui';
import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';
import { isAnswerCorrect } from '@operon/quiz-core';

import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';

import {
  createHubRowActionGroups,
  createHubSortExtractors,
  formatDownloadCount,
} from '../components/hub/columns';
import LearnPanel from '../components/learn/LearnPanel.vue';
import QuizShareDialog from '../components/QuizShareDialog.vue';
import {
  difficultyLabel,
  extractContextualTags,
  questionCountBucket,
  resolvePackLogo,
} from '../components/table/quiz-filter-helpers';
import {
  matchesCachedRowQueryTokens,
  tokenizeSearchQuery,
} from '../components/table/quiz-table-presets';
import { buildDraftQuestions } from '../draft-question';
import * as hubClient from '../hub-client';
import { quizManifest } from '../manifest';
import * as quizRepo from '../quiz-repo';
import { useQuizStore } from '../stores/quiz';
import { isStaleChunkError, reloadOnStaleChunk } from '../utils/chunk-recovery';
import { collectInProgressSessions, savePlaySession } from '../utils/session';
import QuizIndexView from '../views/index.vue';
import QuizPlayView from '../views/play.vue';

describe('@operon/quiz micro-app', () => {
  it('registers index, solo play, and results routes cleanly', () => {
    const t = (k: string) => k;
    const routes = quizManifest.routes(t);
    expect(routes.map((r) => r.name)).toEqual([
      'QuizIndex',
      'QuizHub',
      'QuizPack',
      'QuizLearn',
      'QuizPlay',
      'QuizResults',
    ]);
  });

  it('computes workspace quiz and mistake stats cleanly', () => {
    setActivePinia(createPinia());
    const store = useQuizStore();
    store.quizzes = [
      {
        attemptCount: 1,
        category: 'rust',
        createdAt: '2026-12-18',
        description: '',
        difficulty: 'medium',
        id: 'q1',
        lastScorePct: 80,
        mistakesCount: 2,
        questionCount: 10,
        source: 'csv',
        title: 'Rust Async',
        updatedAt: '2026-12-18',
        workspaceId: 'ws_default',
      },
    ];
    expect(store.stats).toEqual({
      dueReview: 2,
      totalQuestions: 10,
      totalQuizzes: 1,
    });
  });

  it('renders empty state actions when no quizzes exist', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore(pinia);
    vi.spyOn(store, 'fetchQuizzes').mockResolvedValue();

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ component: QuizIndexView, name: 'QuizIndex', path: '/' }],
    });
    await router.push('/');
    await router.isReady();

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(QuizIndexView) });
    setupOperonVxeTable(app);
    app.use(pinia);
    app.use(router);
    app.mount(host);
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(host.textContent).toContain('No practice quizzes yet');
    expect(host.textContent).toContain('Browse library');
    expect(host.textContent).toContain('Create quiz');
    expect(host.textContent).toContain('Import');

    const guideTrigger = host.querySelector(
      '[data-testid="quiz-guide-trigger"]',
    );
    expect(guideTrigger).not.toBeNull();
    expect(host.querySelector('[data-testid="quiz-guide-fab"]')).toBeNull();
    expect(
      host.querySelector('[data-testid="quiz-create-trigger"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('[data-testid="quiz-create-menu-trigger"]'),
    ).not.toBeNull();

    app.unmount();
    host.remove();
  });

  it('shows empty state in review_mistakes mode when zero mistakes remain', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore(pinia);
    vi.spyOn(store, 'openQuiz').mockResolvedValue({
      category: 'rust',
      createdAt: '2026-12-18',
      description: '',
      difficulty: 'medium',
      id: 'q1',
      questions: [
        {
          correctIndices: [0],
          durationSeconds: 45,
          explanation: '',
          id: 'qq1',
          mediaContent: '',
          mediaType: 'none',
          options: ['A', 'B'],
          orderNo: 0,
          points: 1,
          question: 'Sample?',
          questionType: 'single',
          quizId: 'q1',
          wrongCount: 0,
        },
      ],
      source: 'csv',
      title: 'Rust',
      updatedAt: '2026-12-18',
      workspaceId: 'ws_default',
    });
    vi.spyOn(store, 'loadMistakes').mockResolvedValue([]);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/' },
        { component: QuizPlayView, name: 'QuizPlay', path: '/play/:id' },
      ],
    });
    await router.push('/play/q1?mode=review_mistakes');
    await router.isReady();

    const wrapper = mount(QuizPlayView, {
      global: {
        plugins: [pinia, router],
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(wrapper.text()).toContain('All questions mastered.');
  });

  it('rejects a draft whose ticked option has no text', () => {
    const { emptyCorrect, questions } = buildDraftQuestions([
      {
        correctIndex: '2',
        explanation: '',
        mediaContent: '',
        options: ['Alpha', 'Beta', '', ''],
        question: 'Pick one',
      },
    ]);
    expect(questions).toEqual([]);
    expect(emptyCorrect).toEqual([1]);
  });

  it('maps the correct option after empty options are removed', () => {
    const { emptyCorrect, questions } = buildDraftQuestions([
      {
        correctIndex: '2',
        explanation: '',
        mediaContent: '',
        options: ['Alpha', '', 'Gamma', ''],
        question: 'Pick one',
      },
    ]);
    expect(emptyCorrect).toEqual([]);
    expect(questions[0]?.options).toEqual(['Alpha', 'Gamma']);
    expect(questions[0]?.correctIndices).toEqual([1]);

    const multiRes = buildDraftQuestions([
      {
        correctIndex: '0',
        correctIndices: [0, 4],
        explanation: 'Both A and E',
        id: 'qq-keep-1',
        mediaContent: '',
        options: ['A', '', 'C', 'D', 'E'],
        question: 'Pick multi',
        questionType: 'multi',
      },
      {
        correctIndex: '0',
        explanation: '',
        mediaContent: '',
        options: ['Yes', 'No'],
        question: 'How do you feel?',
        questionType: 'survey',
      },
    ]);
    expect(multiRes.emptyCorrect).toEqual([]);
    expect(multiRes.questions[0]?.id).toBe('qq-keep-1');
    expect(multiRes.questions[0]?.questionType).toBe('multi');
    expect(multiRes.questions[0]?.options).toEqual(['A', 'C', 'D', 'E']);
    expect(multiRes.questions[0]?.correctIndices).toEqual([0, 3]);
    expect(multiRes.questions[1]?.questionType).toBe('survey');
  });

  it('checks answers independent of selection order', () => {
    const multi = { correctIndices: [0, 2], questionType: 'multi' };
    expect(isAnswerCorrect(multi, [2, 0])).toBe(true);
    expect(isAnswerCorrect(multi, [0])).toBe(false);
    expect(
      isAnswerCorrect({ correctIndices: [1], questionType: 'single' }, [0]),
    ).toBe(false);
    expect(
      isAnswerCorrect({ correctIndices: [1], questionType: 'survey' }, []),
    ).toBe(false);
    expect(
      isAnswerCorrect({ correctIndices: [1], questionType: 'survey' }, [0]),
    ).toBe(true);
  });

  it('renders QuizIndexView hub tab with tag chips and filters interactively', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore(pinia);
    vi.spyOn(store, 'loadInstalledPacks').mockResolvedValue([]);
    vi.spyOn(hubClient, 'isHubConfigured').mockReturnValue(true);
    vi.spyOn(hubClient, 'fetchHubCatalog').mockResolvedValue([
      {
        category: 'toan-lop-9',
        description: 'Ôn thi vào 10 Hà Nội',
        difficulty: 'medium',
        id: 'toan-lop-9-can-thuc-va-rut-gon',
        language: 'vi',
        questionCount: 25,
        tags: ['toan-lop-9', 'ha-noi', 'can-thuc'],
        title: 'Toán 9: Căn thức',
        updatedAt: '2026-12-20',
        version: 1,
      },
      {
        category: 'java',
        description: 'Core Java basics',
        difficulty: 'easy',
        id: 'java-core',
        language: 'en',
        questionCount: 29,
        tags: ['java'],
        title: 'Java Core',
        updatedAt: '2026-12-20',
        version: 1,
      },
    ]);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/' },
        {
          component: QuizIndexView,
          name: 'QuizHub',
          path: '/hub',
          props: { initialTab: 'hub' },
        },
      ],
    });
    await router.push('/hub');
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
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(host.textContent).toContain('Toán 9: Căn thức');
    expect(host.textContent).toContain('Java Core');

    const searchInput = host.querySelector('input');
    if (!searchInput) throw new Error('missing hub search input');
    searchInput.value = 'can thuc';
    searchInput.dispatchEvent(new Event('input'));
    await vi.waitFor(
      () => {
        expect(host.textContent).toContain('Toán 9: Căn thức');
        expect(host.textContent).not.toContain('Java Core');
      },
      { timeout: 1500 },
    );

    app.unmount();
    host.remove();
  });

  it('detects stale dynamic import errors and guards reload loops', () => {
    expect(
      isStaleChunkError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://quiz.tuquet.com/js/results-Cm_ZuXfx.js',
        ),
      ),
    ).toBe(true);
    expect(isStaleChunkError(new Error('Network offline'))).toBe(false);

    window.sessionStorage.clear();
    const navigate = vi.fn();
    const reload = vi.fn();
    expect(reloadOnStaleChunk('/results/quiz_pack_1', navigate, reload)).toBe(
      true,
    );
    expect(navigate).toHaveBeenCalledWith('/results/quiz_pack_1');
    expect(reload).not.toHaveBeenCalled();

    // Immediate second call within cooldown should be suppressed to prevent reload loops.
    expect(reloadOnStaleChunk('/results/quiz_pack_1', navigate, reload)).toBe(
      false,
    );
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('buckets quiz question counts and matches Vietnamese diacritic-free keywords', () => {
    expect(questionCountBucket(10)).toBe('small');
    expect(questionCountBucket(20)).toBe('small');
    expect(questionCountBucket(21)).toBe('medium');
    expect(questionCountBucket(50)).toBe('medium');
    expect(questionCountBucket(100)).toBe('large');
    expect(difficultyLabel('easy')).toBe('Easy');
    expect(difficultyLabel('medium')).toBe('Medium');
    expect(difficultyLabel('hard')).toBe('Hard');
  });

  it('resolves safe explicit SVG logos and falls back by topic/tag', () => {
    expect(resolvePackLogo({ logo: '/logos/java.svg' })).toBe(
      '/logos/java.svg',
    );
    const safeDataSvg =
      'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3C%2Fsvg%3E';
    expect(resolvePackLogo({ logo: safeDataSvg })).toBe(safeDataSvg);
    expect(
      resolvePackLogo({
        logo: 'https://evil.example/logo.svg',
      }),
    ).toBeNull();
    expect(
      resolvePackLogo({
        logo: 'data:image/svg+xml,<svg onload=alert(1)></svg>',
      }),
    ).toBeNull();
    expect(
      resolvePackLogo({
        category: 'general',
        logo: 'https://evil.example/logo.svg',
        tags: ['rust'],
      }),
    ).toBe('/logos/rust.svg');
    expect(resolvePackLogo({ category: 'python' })).toBe('/logos/python.svg');
    expect(resolvePackLogo({ category: 'nodejs' })).toBe('/logos/nodejs.svg');
    expect(resolvePackLogo({ category: 'javascript' })).toBe(
      '/logos/nodejs.svg',
    );
    expect(resolvePackLogo({ category: 'toan-lop-9' })).toBe('/logos/math.svg');
    expect(resolvePackLogo({ category: 'tap-lam-van-lop-1' })).toBe(
      '/logos/vietnamese.svg',
    );
    expect(
      resolvePackLogo({ category: 'history', tags: ['world'] }),
    ).toBeNull();
  });

  it('extracts up to 2 prioritized contextual level/grade tags', () => {
    expect(extractContextualTags(undefined)).toEqual([]);
    expect(extractContextualTags(['gdpt-2018', 'dai-so', 'lop-7'])).toEqual([
      'lop-7',
    ]);
    expect(
      extractContextualTags(['nguoi-moi', 'hsk-3', 'hsk-1', 'hsk-2', 'hsk-1']),
    ).toEqual(['hsk-1', 'hsk-2']);
    expect(
      extractContextualTags(['interview', 'oop', 'core-java', 'java']),
    ).toEqual(['core-java']);
    expect(
      extractContextualTags(['concurrency', 'jvm', 'lop-9', 'nguoi-moi']),
    ).toEqual(['lop-9', 'jvm']);
    expect(extractContextualTags(['nguoi-moi', 'pinyin'])).toEqual([
      'nguoi-moi',
    ]);
  });

  it('auto-opens onboarding dialog only in standalone mode until dismissed', async () => {
    const storeMap = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      clear: () => storeMap.clear(),
      getItem: (k: string) => storeMap.get(k) ?? null,
      removeItem: (k: string) => {
        storeMap.delete(k);
      },
      setItem: (k: string, v: string) => {
        storeMap.set(k, String(v));
      },
    });

    const { createMockKernel, KERNEL_INJECTION_KEY } =
      await import('@operon/kernel');
    const { ONBOARDING_STORAGE_KEY } = await import('../utils/onboarding');
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore(pinia);
    vi.spyOn(store, 'fetchQuizzes').mockResolvedValue();

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/' },
        {
          component: QuizIndexView,
          name: 'QuizHub',
          path: '/hub',
          props: { initialTab: 'hub' },
        },
      ],
    });
    await router.push('/');
    await router.isReady();

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({ render: () => h(QuizIndexView) });
    setupOperonVxeTable(app);
    app.provide(
      KERNEL_INJECTION_KEY,
      createMockKernel(
        { standalone: true },
        { skipInitialWorkspaceRefresh: true },
      ),
    );
    app.use(pinia);
    app.use(router);
    app.mount(host);
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(document.body.textContent).toContain('Quick start in 3 steps');
    const dialog = document.body.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('missing onboarding dialog');
    const browseBtn = [...dialog.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Browse library'),
    );
    if (!browseBtn) throw new Error('missing dialog Browse library button');
    browseBtn.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    expect(storeMap.get(ONBOARDING_STORAGE_KEY)).toBe('1');
    expect(router.currentRoute.value.name).toBe('QuizHub');

    app.unmount();
    host.remove();
  });

  it('keeps LearnPanel mode tabs non-shrinking above the scrollable content', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore(pinia);
    vi.spyOn(store, 'fetchQuizzes').mockResolvedValue();
    vi.spyOn(store, 'loadInstalledPacks').mockResolvedValue([
      {
        comparisons: [
          {
            columns: ['A', 'B'],
            id: 'cmp-1',
            rows: [{ a: 'one', aspect: 'Mode', b: 'two' }],
            title: 'Compare A vs B',
          },
        ],
        hubId: 'hub-1',
        installedAt: '2026-12-21',
        lessons: [
          {
            id: 'les-1',
            summary: 'Lesson summary',
            title: 'Lesson 1',
            topic: 'intro',
          },
        ],
        quizId: 'q-learn',
        terms: [{ definition: 'Def', term: 'Term 1' }],
        version: 1,
      },
    ] as never);
    vi.spyOn(quizRepo, 'getQuiz').mockResolvedValue({
      attemptCount: 0,
      category: 'rust',
      createdAt: '2026-12-21',
      description: '',
      difficulty: 'easy',
      id: 'q-learn',
      lastScorePct: null,
      mistakesCount: 0,
      questionCount: 1,
      questions: [
        {
          choices: ['Yes', 'No'],
          correctAnswer: 'Yes',
          explanation: '',
          id: 'qq-1',
          prompt: 'Q1?',
          topic: 'intro',
          type: 'single_choice',
        },
      ],
      source: 'json',
      title: 'Learn Pack',
      updatedAt: '2026-12-21',
      workspaceId: 'ws_default',
    } as never);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ component: QuizIndexView, name: 'QuizIndex', path: '/' }],
    });
    await router.push('/');
    await router.isReady();

    const wrapper = mount(LearnPanel, {
      global: { plugins: [pinia, router] },
    });
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const tabsEl = wrapper.get('[data-testid="learn-mode-tabs"]');
    expect(tabsEl.element.parentElement?.className).toContain('shrink-0');
    expect(tabsEl.classes()).not.toContain('overflow-x-auto');
    expect(wrapper.find('[data-testid="learn-path"]').exists()).toBe(true);

    await wrapper.get('[data-testid="learn-mode-terms"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="learn-terms"]').exists()).toBe(true);

    await wrapper.get('[data-testid="learn-mode-compare"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="learn-compare"]').exists()).toBe(true);

    wrapper.unmount();
  });

  it('collects freshest in-progress sessions in a single pass and caches keyword haystacks', () => {
    const storeMap = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      clear: () => storeMap.clear(),
      getItem: (k: string) => storeMap.get(k) ?? null,
      key: (idx: number) => [...storeMap.keys()][idx] ?? null,
      get length() {
        return storeMap.size;
      },
      removeItem: (k: string) => {
        storeMap.delete(k);
      },
      setItem: (k: string, v: string) => {
        storeMap.set(k, String(v));
      },
    });

    const sampleItem = {
      optionOrder: [0, 1],
      question: {
        correctIndices: [0],
        durationSeconds: 30,
        explanation: '',
        id: 'q-1',
        lastReviewedAt: null,
        mediaContent: '',
        mediaType: 'none',
        nextReviewAt: null,
        options: ['A', 'B'],
        orderNo: 0,
        points: 1,
        question: 'Q1',
        questionType: 'single' as const,
        quizId: 'quiz-a',
        wrongCount: 0,
      },
    };
    savePlaySession(
      'operon-quiz-play-session:v1:quiz-a:solo:all:00',
      {
        checkedMap: {},
        currentIndex: 0,
        elapsedMs: 1000,
        items: [sampleItem],
        responseMsMap: {},
        selectedMap: {},
        totalAvailable: 1,
      },
      1000,
    );
    savePlaySession(
      'operon-quiz-play-session:v1:quiz-a:solo:all:11',
      {
        checkedMap: {},
        currentIndex: 0,
        elapsedMs: 2000,
        items: [sampleItem],
        responseMsMap: {},
        selectedMap: {},
        totalAvailable: 1,
      },
      2000,
    );

    const sessions = collectInProgressSessions(2500);
    expect(sessions['quiz-a']?.savedAt).toBe(2000);
    expect(sessions['quiz-a']?.shuffle).toBe(true);

    let builds = 0;
    const row = { id: 'r1', title: 'Lập trình Rust cơ bản' };
    const buildParts = (r: typeof row) => {
      builds += 1;
      return [r.title];
    };
    expect(
      matchesCachedRowQueryTokens(
        row,
        buildParts,
        tokenizeSearchQuery('lap trinh'),
      ),
    ).toBe(true);
    expect(
      matchesCachedRowQueryTokens(row, buildParts, tokenizeSearchQuery('rust')),
    ).toBe(true);
    expect(
      matchesCachedRowQueryTokens(
        row,
        buildParts,
        tokenizeSearchQuery('xac suat'),
      ),
    ).toBe(false);
    expect(builds).toBe(1);
  });

  it('renders QuizShareDialog QR code as a single SVG path element', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () =>
        h(QuizShareDialog, {
          open: true,
          title: 'Rust Pack',
          url: 'https://operon.tuquet.com/quiz/pack/rust',
        }),
    });
    app.mount(host);
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const frame = document.body.querySelector('[data-testid="quiz-qr-frame"]');
    expect(frame).not.toBeNull();
    expect(frame?.querySelectorAll('path').length).toBe(1);
    expect(frame?.querySelectorAll('rect').length).toBe(1);

    app.unmount();
    host.remove();
  });

  it('auto-reads question 1 when toggled and auto-reads question 2 after clicking Next', async () => {
    vi.useFakeTimers();
    const speak = vi.fn();
    const cancel = vi.fn();
    class MockUtterance {
      lang = '';
      rate = 1;
      text: string;
      voice: unknown = null;
      constructor(text: string) {
        this.text = text;
      }
      addEventListener() {}
      removeEventListener() {}
    }
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel,
        getVoices: () => [
          { lang: 'vi-VN', localService: true, name: 'HoaiMy' },
        ],
        paused: false,
        pending: false,
        resume: vi.fn(),
        speak,
        speaking: false,
      },
    });
    window.localStorage.removeItem('operon-quiz-auto-read');
    window.localStorage.removeItem('operon-quiz-play:q-auto:solo:all');

    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore(pinia);
    vi.spyOn(store, 'fetchBookmarkedIds').mockResolvedValue(new Set());
    vi.spyOn(store, 'openQuiz').mockResolvedValue({
      category: 'toan-lop-7',
      createdAt: '2026-12-20',
      description: '',
      difficulty: 'easy',
      id: 'q-auto',
      questions: [
        {
          correctIndices: [0],
          durationSeconds: 45,
          explanation: '',
          id: 'qq1',
          mediaContent: '',
          mediaType: 'none',
          options: ['Một', 'Hai'],
          orderNo: 0,
          points: 1,
          question: 'Câu hỏi một là gì?',
          questionType: 'single',
          quizId: 'q-auto',
          wrongCount: 0,
        },
        {
          correctIndices: [1],
          durationSeconds: 45,
          explanation: '',
          id: 'qq2',
          mediaContent: '',
          mediaType: 'none',
          options: ['Ba', 'Bốn'],
          orderNo: 1,
          points: 1,
          question: 'Câu hỏi hai là gì?',
          questionType: 'single',
          quizId: 'q-auto',
          wrongCount: 0,
        },
      ],
      source: 'manual',
      title: 'Auto Read Test',
      updatedAt: '2026-12-20',
    });

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/' },
        { component: QuizPlayView, name: 'QuizPlay', path: '/play/:id' },
      ],
    });
    await router.push('/play/q-auto?shuffle=0&shuffleOptions=0');
    await router.isReady();

    const wrapper = mount(QuizPlayView, {
      global: { plugins: [pinia, router] },
    });
    await vi.advanceTimersByTimeAsync(20);
    await nextTick();

    const autoBtn = wrapper.find('[data-testid="quiz-auto-read-btn"]');
    expect(autoBtn.exists()).toBe(true);
    await autoBtn.trigger('click');
    await vi.advanceTimersByTimeAsync(110);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(
      (speak.mock.calls[0]?.[0] as MockUtterance | undefined)?.text,
    ).toContain('Câu hỏi một là gì?');

    // Select an option, check answer, then click Next.
    const optionButtons = wrapper.findAll('[role="radio"], [role="checkbox"]');
    const firstOption = optionButtons[0];
    if (!firstOption) throw new Error('missing quiz option button');
    await firstOption.trigger('click');
    const footerButtons = wrapper.findAll(
      'footer button, [class*="CardFooter"] button, button',
    );
    const checkBtn = footerButtons.find((b) =>
      /Check answer|Kiểm tra đáp án/i.test(b.text()),
    );
    if (!checkBtn) throw new Error('missing check button');
    await checkBtn.trigger('click');
    await nextTick();

    const nextBtn = wrapper
      .findAll('button')
      .find((b) =>
        /^(Next|Next question|Câu tiếp theo)$/i.test(b.text().trim()),
      );
    if (!nextBtn) throw new Error('missing next button');
    await nextBtn.trigger('click');
    await nextTick();
    await vi.advanceTimersByTimeAsync(120);

    expect(speak).toHaveBeenCalledTimes(2);
    expect(
      (speak.mock.calls[1]?.[0] as MockUtterance | undefined)?.text,
    ).toContain('Câu hỏi hai là gì?');

    wrapper.unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('defers persisted auto-read until first user gesture when autoplay is locked', async () => {
    vi.useFakeTimers();
    const speak = vi.fn();
    const cancel = vi.fn();
    class MockUtterance {
      lang = '';
      rate = 1;
      text: string;
      voice: unknown = null;
      constructor(text: string) {
        this.text = text;
      }
      addEventListener() {}
      removeEventListener() {}
    }
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel,
        getVoices: () => [
          { lang: 'vi-VN', localService: true, name: 'HoaiMy' },
        ],
        paused: false,
        pending: false,
        resume: vi.fn(),
        speak,
        speaking: false,
      },
    });
    const storeMap = new Map<string, string>([['operon-quiz-auto-read', '1']]);
    vi.stubGlobal('localStorage', {
      clear: () => storeMap.clear(),
      getItem: (k: string) => storeMap.get(k) ?? null,
      removeItem: (k: string) => {
        storeMap.delete(k);
      },
      setItem: (k: string, v: string) => {
        storeMap.set(k, String(v));
      },
    });
    const originalUserActivation = Object.getOwnPropertyDescriptor(
      navigator,
      'userActivation',
    );
    const userActivation = { hasBeenActive: false };
    Object.defineProperty(navigator, 'userActivation', {
      configurable: true,
      value: userActivation,
    });

    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore(pinia);
    vi.spyOn(store, 'fetchBookmarkedIds').mockResolvedValue(new Set());
    vi.spyOn(store, 'openQuiz').mockResolvedValue({
      category: 'toan-lop-7',
      createdAt: '2026-12-20',
      description: '',
      difficulty: 'easy',
      id: 'q-auto-lock',
      questions: [
        {
          correctIndices: [0],
          durationSeconds: 45,
          explanation: '',
          id: 'qq-lock-1',
          mediaContent: '',
          mediaType: 'none',
          options: ['Một', 'Hai'],
          orderNo: 0,
          points: 1,
          question: 'Câu hỏi tự đọc bị khóa ban đầu?',
          questionType: 'single',
          quizId: 'q-auto-lock',
          wrongCount: 0,
        },
      ],
      source: 'manual',
      title: 'Auto Read Unlock Test',
      updatedAt: '2026-12-20',
    });

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/' },
        { component: QuizPlayView, name: 'QuizPlay', path: '/play/:id' },
      ],
    });
    await router.push('/play/q-auto-lock?shuffle=0&shuffleOptions=0');
    await router.isReady();

    const wrapper = mount(QuizPlayView, {
      attachTo: document.body,
      global: { plugins: [pinia, router] },
    });
    try {
      await vi.advanceTimersByTimeAsync(120);
      await nextTick();

      const autoBtn = wrapper.find('[data-testid="quiz-auto-read-btn"]');
      expect(autoBtn.attributes('aria-pressed')).toBe('true');
      expect(speak).not.toHaveBeenCalled();

      // First neutral user interaction activates audio and reads question 1 (single-select intentionally stops question reading).
      userActivation.hasBeenActive = true;
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await vi.advanceTimersByTimeAsync(20);
      await nextTick();

      expect(speak).toHaveBeenCalledTimes(1);
      expect(
        (speak.mock.calls[0]?.[0] as MockUtterance | undefined)?.text,
      ).toContain('Câu hỏi tự đọc bị khóa ban đầu?');
    } finally {
      wrapper.unmount();
      if (originalUserActivation) {
        Object.defineProperty(
          navigator,
          'userActivation',
          originalUserActivation,
        );
      } else {
        Reflect.deleteProperty(navigator, 'userActivation');
      }
      window.localStorage.removeItem('operon-quiz-auto-read');
      vi.useRealTimers();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  it('formats download counts compactly and sorts Hub packs by selected period', () => {
    expect(formatDownloadCount(0)).toBe('0');
    expect(formatDownloadCount(42)).toBe('42');
    expect(formatDownloadCount(1250)).toBe('1.3K');
    expect(formatDownloadCount(1_500_000)).toBe('1.5M');

    let period: 'day' | 'month' | 'total' | 'week' | 'year' = 'day';
    const extractors = createHubSortExtractors(
      () => ({}),
      () => period,
    );
    const downloadsSort = extractors.downloads;
    if (!downloadsSort) throw new Error('missing downloads sort extractor');

    const pack = {
      category: 'database',
      description: '',
      difficulty: 'medium',
      downloads: { day: 3, month: 40, total: 500, week: 15, year: 220 },
      id: 'pg-1',
      language: 'vi',
      questionCount: 20,
      tags: [],
      title: 'PostgreSQL',
      updatedAt: '2026-12-20',
      version: 1,
    };

    expect(downloadsSort(pack)).toBe(3);
    period = 'week';
    expect(downloadsSort(pack)).toBe(15);
    period = 'month';
    expect(downloadsSort(pack)).toBe(40);
    period = 'year';
    expect(downloadsSort(pack)).toBe(220);
    period = 'total';
    expect(downloadsSort(pack)).toBe(500);
  });

  it('switches ranking period strip and displays top rank badges in Hub', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore(pinia);
    vi.spyOn(store, 'loadInstalledPacks').mockResolvedValue([]);
    vi.spyOn(hubClient, 'isHubConfigured').mockReturnValue(true);
    vi.spyOn(hubClient, 'readCachedHubCatalog').mockResolvedValue(null);
    vi.spyOn(hubClient, 'fetchHubCatalog').mockResolvedValue([
      {
        category: 'database',
        description: 'SQL tuning',
        difficulty: 'medium',
        downloads: { day: 1, month: 100, total: 100, week: 5, year: 100 },
        id: 'pg-top-month',
        language: 'vi',
        questionCount: 20,
        tags: [],
        title: 'Postgres Monthly King',
        updatedAt: '2026-12-20',
        version: 1,
      },
      {
        category: 'backend',
        description: 'Cache guide',
        difficulty: 'easy',
        downloads: { day: 9, month: 20, total: 20, week: 18, year: 20 },
        id: 'redis-top-day',
        language: 'vi',
        questionCount: 15,
        tags: [],
        title: 'Redis Daily King',
        updatedAt: '2026-12-21',
        version: 1,
      },
    ]);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/' },
        {
          component: QuizIndexView,
          name: 'QuizHub',
          path: '/hub',
          props: { initialTab: 'hub' },
        },
      ],
    });
    await router.push('/hub');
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
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    const openRankPopover = async () => {
      const trigger = host.querySelector(
        '[data-testid="hub-rank-trigger"]',
      ) as HTMLButtonElement | null;
      if (!trigger) throw new Error('missing ranking popover trigger');
      trigger.click();
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve, 30));
      await nextTick();
      return trigger;
    };

    const trigger = await openRankPopover();
    const monthBtn = document.querySelector(
      '[data-testid="hub-rank-month"]',
    ) as HTMLButtonElement | null;
    if (!monthBtn) throw new Error('missing month ranking button');
    monthBtn.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    expect(trigger.textContent).toContain('Month');
    expect(
      host.querySelector('[data-testid="hub-rank-badge-1"]')?.textContent,
    ).toContain('#1');

    const text = host.textContent ?? '';
    expect(text.indexOf('Postgres Monthly King')).toBeLessThan(
      text.indexOf('Redis Daily King'),
    );

    await openRankPopover();
    const dayBtn = document.querySelector(
      '[data-testid="hub-rank-day"]',
    ) as HTMLButtonElement | null;
    if (!dayBtn) throw new Error('missing day ranking button');
    dayBtn.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    expect(trigger.textContent).toContain('Day');
    const dayText = host.textContent ?? '';
    expect(dayText.indexOf('Redis Daily King')).toBeLessThan(
      dayText.indexOf('Postgres Monthly King'),
    );

    app.unmount();
    host.remove();
    vi.restoreAllMocks();
  });

  it('exposes combo Play and Download actions on available Hub packs and plays immediately on click', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore();

    const availablePack = {
      category: 'database',
      description: 'Core internals',
      difficulty: 'medium',
      id: 'pg-combo',
      language: 'vi',
      questionCount: 10,
      tags: ['postgresql'],
      title: 'PostgreSQL Combo',
      updatedAt: '2026-12-22',
      version: 1,
    };

    const groups = createHubRowActionGroups(
      availablePack,
      'available',
      false,
      false,
      'Download',
      {
        onInstall: vi.fn(),
        onPlay: vi.fn(),
        onPreview: vi.fn(),
        onShare: vi.fn(),
      },
    );
    expect(groups[0]?.items.map((item) => item.id)).toEqual([
      'play',
      'preview',
      'share-qr',
      'install',
    ]);

    vi.spyOn(quizRepo, 'listInstalledPacks').mockResolvedValue([]);
    vi.spyOn(hubClient, 'isHubConfigured').mockReturnValue(true);
    vi.spyOn(hubClient, 'readCachedHubCatalog').mockResolvedValue(null);
    vi.spyOn(hubClient, 'fetchHubCatalog').mockResolvedValue([availablePack]);
    const fetchPackSpy = vi.spyOn(hubClient, 'fetchHubPack').mockResolvedValue({
      ...availablePack,
      questions: [
        {
          correctIndices: [0],
          options: ['A', 'B'],
          question: 'What is MVCC?',
        },
      ],
    });
    const installSpy = vi.spyOn(store, 'installPack').mockResolvedValue({
      quizId: 'quiz-pg-combo',
      version: 1,
    });
    vi.spyOn(hubClient, 'recordHubPackDownload').mockResolvedValue(1);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/' },
        {
          component: QuizIndexView,
          name: 'QuizHub',
          path: '/hub',
          props: { initialTab: 'hub' },
        },
        {
          component: { template: '<div data-testid="play-stub" />' },
          name: 'QuizPlay',
          path: '/play/:id',
        },
      ],
    });
    await router.push('/hub');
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
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    const playBtn = host.querySelector(
      '[data-testid="hub-row-play"], [data-testid="hub-card-play"]',
    ) as HTMLButtonElement | null;
    const downloadBtn = host.querySelector(
      '[data-testid="hub-row-download"], [data-testid="hub-card-download"]',
    ) as HTMLButtonElement | null;
    expect(playBtn).not.toBeNull();
    expect(downloadBtn).not.toBeNull();

    playBtn?.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 50));
    await nextTick();

    expect(fetchPackSpy).toHaveBeenCalledWith('pg-combo');
    expect(installSpy).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.name).toBe('QuizPlay');
    expect(router.currentRoute.value.params.id).toBe('quiz-pg-combo');

    app.unmount();
    host.remove();
    vi.restoreAllMocks();
  });

  it('pushes an in-app bell notification when downloading a Hub pack', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useQuizStore();

    const availablePack = {
      category: 'database',
      description: 'Core internals',
      difficulty: 'medium',
      id: 'pg-bell',
      language: 'vi',
      questionCount: 10,
      tags: ['postgresql'],
      title: 'PostgreSQL Bell Test',
      updatedAt: '2026-12-22',
      version: 1,
    };

    const pushSpy = vi.fn().mockResolvedValue(undefined);
    const mockKernel = createMockKernel({
      notifications: {
        getPermission: async () => 'default',
        platform: 'web',
        push: pushSpy,
        requestPermission: async () => 'default',
      },
    });

    vi.spyOn(quizRepo, 'listInstalledPacks').mockResolvedValue([]);
    vi.spyOn(hubClient, 'isHubConfigured').mockReturnValue(true);
    vi.spyOn(hubClient, 'readCachedHubCatalog').mockResolvedValue(null);
    vi.spyOn(hubClient, 'fetchHubCatalog').mockResolvedValue([availablePack]);
    vi.spyOn(hubClient, 'fetchHubPack').mockResolvedValue({
      ...availablePack,
      questions: [
        {
          correctIndices: [0],
          options: ['A', 'B'],
          question: 'What is WAL?',
        },
      ],
    });
    vi.spyOn(store, 'installPack').mockResolvedValue({
      quizId: 'quiz-pg-bell',
      version: 1,
    });
    vi.spyOn(hubClient, 'recordHubPackDownload').mockResolvedValue(1);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: QuizIndexView, name: 'QuizIndex', path: '/' },
        {
          component: QuizIndexView,
          name: 'QuizHub',
          path: '/hub',
          props: { initialTab: 'hub' },
        },
      ],
    });
    await router.push('/hub');
    await router.isReady();

    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp({
      render: () => h(QuizIndexView, { initialTab: 'hub' }),
    });
    app.provide(KERNEL_INJECTION_KEY, mockKernel);
    setupOperonVxeTable(app);
    app.use(pinia);
    app.use(router);
    app.mount(host);
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    const downloadBtn = host.querySelector(
      '[data-testid="hub-row-download"], [data-testid="hub-card-download"]',
    ) as HTMLButtonElement | null;
    expect(downloadBtn).not.toBeNull();
    downloadBtn?.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 50));
    await nextTick();

    expect(pushSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: ['in-app'],
        severity: 'success',
        title: expect.stringContaining('PostgreSQL Bell Test'),
      }),
    );

    app.unmount();
    host.remove();
    vi.restoreAllMocks();
  });
});

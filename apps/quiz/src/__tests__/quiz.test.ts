import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';

import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';

import { buildDraftQuestions, isAnswerCorrect } from '../draft-question';
import { quizManifest } from '../manifest';
import { useQuizStore } from '../stores/quiz';
import QuizIndexView from '../views/index.vue';
import QuizPlayView from '../views/play.vue';

describe('@operon/quiz micro-app', () => {
  it('registers index, solo play, and results routes cleanly', () => {
    const t = (k: string) => k;
    const routes = quizManifest.routes(t);
    expect(routes.map((r) => r.name)).toEqual([
      'QuizIndex',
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
    vi.spyOn(store, 'fetchSecretNames').mockResolvedValue();
    vi.spyOn(store, 'subscribeEvents').mockImplementation(() => {});

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ component: QuizIndexView, name: 'QuizIndex', path: '/' }],
    });
    await router.push('/');
    await router.isReady();

    const wrapper = mount(QuizIndexView, {
      global: {
        plugins: [pinia, router],
      },
    });

    expect(wrapper.text()).toContain('No practice quizzes yet');
    expect(wrapper.text()).toContain('Import CSV / JSON');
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

    expect(wrapper.text()).toContain(
      'All questions in this quiz are mastered.',
    );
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
});

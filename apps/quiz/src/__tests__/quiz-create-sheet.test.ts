import type { QuizDetailRecord } from '@operon/quiz-core';

import { flushPromises, mount } from '@vue/test-utils';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import QuizCreateSheet from '../components/QuizCreateSheet.vue';

const createQuizMock = vi.hoisted(() => vi.fn());
const updateQuizMock = vi.hoisted(() => vi.fn());

vi.mock('../locales', () => ({
  $t: (key: string) => key,
}));

vi.mock('../stores/quiz', () => ({
  useQuizStore: () => ({
    createQuiz: createQuizMock,
    updateQuiz: updateQuizMock,
  }),
}));

const sampleQuiz: QuizDetailRecord = {
  category: 'math',
  createdAt: '2026-01-01T00:00:00.000Z',
  description: 'Sample description',
  difficulty: 'easy',
  id: 'quiz-1',
  logo: '/logos/math.svg',
  questions: [
    {
      correctIndices: [1],
      durationSeconds: 30,
      explanation: '2 + 2 = 4',
      id: 'q-1',
      lastReviewedAt: null,
      mediaContent: '',
      mediaType: 'none',
      nextReviewAt: null,
      options: ['3', '4', '5', '6'],
      orderNo: 0,
      points: 1,
      question: 'What is 2 + 2?',
      questionType: 'single',
      quizId: 'quiz-1',
      wrongCount: 0,
    },
    {
      correctIndices: [0],
      durationSeconds: 30,
      explanation: '1 + 1 = 2',
      id: 'q-2',
      lastReviewedAt: null,
      mediaContent: '',
      mediaType: 'none',
      nextReviewAt: null,
      options: ['2', '3', '4', '5'],
      orderNo: 1,
      points: 1,
      question: 'What is 1 + 1?',
      questionType: 'single',
      quizId: 'quiz-1',
      wrongCount: 0,
    },
  ],
  source: 'hub',
  title: 'Math Basics',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('quiz create sheet', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    createQuizMock.mockReset();
    createQuizMock.mockImplementation(async (payload: any) => ({
      ...sampleQuiz,
      ...payload,
      id: 'quiz-new',
    }));
    updateQuizMock.mockReset();
    updateQuizMock.mockImplementation(async (_id: string, payload: any) => ({
      ...sampleQuiz,
      ...payload,
    }));
  });

  it('populates title, metadata, and questions on the very first lazy mount when opened in edit mode', async () => {
    const wrapper = mount(QuizCreateSheet, {
      attachTo: document.body,
      global: {
        stubs: {
          Teleport: { template: '<div><slot /></div>' },
        },
      },
      props: {
        editingQuiz: sampleQuiz,
        open: true,
      },
    });
    await flushPromises();

    const titleInput = wrapper.find('#quiz-create-title')
      .element as HTMLInputElement;
    expect(titleInput.value).toBe('Math Basics');

    const descInput = wrapper.find('#quiz-create-desc')
      .element as HTMLTextAreaElement;
    expect(descInput.value).toBe('Sample description');

    const categoryInput = wrapper.find('#quiz-create-category')
      .element as HTMLInputElement;
    expect(categoryInput.value).toBe('math');

    const trigger = wrapper.find('#quiz-create-logo-trigger');
    expect(trigger.attributes('aria-label')).toContain('quiz.logoMath');
    await trigger.trigger('click');
    await flushPromises();

    const mathBtn = wrapper.find('button[data-logo-src="/logos/math.svg"]');
    expect(mathBtn.exists()).toBe(true);
    expect(mathBtn.attributes('aria-pressed')).toBe('true');

    const pythonBtn = wrapper.find('button[data-logo-src="/logos/python.svg"]');
    await pythonBtn.trigger('click');
    await flushPromises();
    expect(trigger.attributes('aria-label')).toContain('quiz.logoPython');

    const qInputs = wrapper.findAll('input[id^="quiz-q-"]');
    expect(qInputs).toHaveLength(2);
    const [q0, q1] = qInputs;
    if (!q0 || !q1) throw new Error('Expected 2 question inputs');
    expect((q0.element as HTMLInputElement).value).toBe('What is 2 + 2?');
    expect((q1.element as HTMLInputElement).value).toBe('What is 1 + 1?');

    const saveBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('quiz.saveQuiz'));
    expect(saveBtn).toBeDefined();
    if (!saveBtn) throw new Error('Expected save button');
    expect(saveBtn.attributes('disabled')).toBeUndefined();

    // Edit question #1 only and verify save sends updated Q1, updated logo, and untouched Q2
    await q0.setValue('What is 2 + 2 (edited)?');
    await saveBtn.trigger('click');
    await flushPromises();

    expect(updateQuizMock).toHaveBeenCalledTimes(1);
    const firstCall = updateQuizMock.mock.calls[0];
    if (!firstCall) throw new Error('Expected updateQuiz call');
    const [id, payload] = firstCall;
    expect(id).toBe('quiz-1');
    expect(payload.logo).toBe('/logos/python.svg');
    expect(payload.questions[0].question).toBe('What is 2 + 2 (edited)?');
    expect(payload.questions[0].id).toBe('q-1');
    expect(payload.questions[1].question).toBe('What is 1 + 1?');
    expect(payload.questions[1].id).toBe('q-2');

    wrapper.unmount();
  });

  it('saves selected preset icon when creating a new quiz', async () => {
    const wrapper = mount(QuizCreateSheet, {
      attachTo: document.body,
      global: {
        stubs: {
          Teleport: { template: '<div><slot /></div>' },
        },
      },
      props: {
        editingQuiz: null,
        open: true,
      },
    });
    await flushPromises();

    await wrapper.find('#quiz-create-title').setValue('English Starter');
    const trigger = wrapper.find('#quiz-create-logo-trigger');
    await trigger.trigger('click');
    await flushPromises();

    const engBtn = wrapper.find('button[data-logo-src="/logos/english.svg"]');
    expect(engBtn.exists()).toBe(true);
    await engBtn.trigger('click');
    await flushPromises();
    expect(trigger.attributes('aria-label')).toContain('quiz.logoEnglish');

    const qInput = wrapper.find('input[id^="quiz-q-"]');
    await qInput.setValue('Hello means?');
    const opt1Input = wrapper.find('input[id$="-text-1"]');
    await opt1Input.setValue('Xin chào');
    const opt2Input = wrapper.find('input[id$="-text-2"]');
    await opt2Input.setValue('Tạm biệt');

    const saveBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('quiz.saveQuiz'));
    if (!saveBtn) throw new Error('Expected save button');
    await saveBtn.trigger('click');
    await flushPromises();

    expect(createQuizMock).toHaveBeenCalledTimes(1);
    const firstCall = createQuizMock.mock.calls[0];
    if (!firstCall) throw new Error('Expected createQuiz call');
    expect(firstCall[0].logo).toBe('/logos/english.svg');

    wrapper.unmount();
  });
});

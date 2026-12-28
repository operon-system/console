import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';

import { describe, expect, it } from 'vitest';

import LearnCompareTab from '../components/learn/LearnCompareTab.vue';
import LearnPathTab from '../components/learn/LearnPathTab.vue';
import LearnTermsTab from '../components/learn/LearnTermsTab.vue';
import QuizCodeTraceBlock from '../components/play/QuizCodeTraceBlock.vue';
import QuizQuestionOptions from '../components/play/QuizQuestionOptions.vue';
import {
  buildPlayQueryParams,
  parsePlaySessionOptions,
} from '../utils/session';

describe('quiz UI upgrade components', () => {
  it('renders inline code tags and aspect header in LearnCompareTab', () => {
    const wrapper = mount(LearnCompareTab, {
      props: {
        comparisons: [
          {
            analogy: 'Compare `A` vs `B`',
            columns: ['`Prompt` rules', '`CI` guardrails'],
            id: 'cmp-1',
            rows: [
              {
                a: 'Uses `AGENTS.md` guidance',
                aspect: 'Enforcement',
                b: 'Uses `gitleaks` hook',
              },
            ],
            title: '`Soft` vs `Hard`',
          },
        ],
      },
    });
    expect(wrapper.findAll('code').length).toBeGreaterThanOrEqual(5);
    expect(wrapper.text()).not.toContain('`AGENTS.md`');
    expect(wrapper.find('thead th').text()).not.toBe('—');
  });

  it('opens the first lesson by default and emits openTerm from term chips in LearnPathTab', async () => {
    const wrapper = mount(LearnPathTab, {
      props: {
        lessons: [
          {
            count: 3,
            lesson: {
              id: 'l-1',
              summary: 'Summary with `KV Cache`',
              terms: ['Context Rot'],
              title: 'Lesson 1',
              topic: 'ctx-1',
            },
            packTitle: 'AI Pack',
            quizId: 'pack-1',
          },
          {
            count: 2,
            lesson: {
              id: 'l-2',
              summary: 'Second summary',
              title: 'Lesson 2',
              topic: 'ctx-2',
            },
            packTitle: 'AI Pack',
            quizId: 'pack-1',
          },
        ],
      },
    });
    await nextTick();
    const chip = wrapper.get('[data-testid="learn-lesson-term-Context Rot"]');
    await chip.trigger('click');
    expect(wrapper.emitted('openTerm')?.[0]).toEqual(['Context Rot', 'pack-1']);
  });

  it('highlights confuseWith Alert with inline code when flashcard is flipped in LearnTermsTab', async () => {
    const wrapper = mount(LearnTermsTab, {
      props: {
        terms: [
          {
            key: 'pack-1::0::Context Rot',
            term: {
              analogy: 'Messy desk with `logs`',
              confuseWith: 'Hard `overflow` limit',
              definition: 'Reasoning degrades over long context',
              term: 'Context Rot',
              topic: 'ctx-1',
            },
          },
          {
            key: 'pack-1::1::SSOT',
            term: {
              definition: 'Single source of truth',
              term: 'SSOT',
              topic: 'ctx-2',
            },
          },
        ],
      },
    });
    await wrapper.get('[data-testid="learn-term-card"]').trigger('click');
    await nextTick();
    const confuse = wrapper.get('[data-testid="learn-term-confuse"]');
    expect(confuse.find('code').text()).toBe('overflow');
    expect(wrapper.find('[data-testid="learn-term-chips"]').exists()).toBe(
      true,
    );
  });

  it('renders inline optionExplanations under every wrong option after checking', () => {
    const wrapper = mount(QuizQuestionOptions, {
      props: {
        isChecked: true,
        isMultiSelect: false,
        item: {
          optionOrder: [0, 1, 2],
          question: {
            correctIndices: [1],
            durationSeconds: 45,
            explanation: 'Explanation',
            id: 'q-1',
            mediaContent: '',
            mediaType: 'none',
            optionExplanations: {
              '0': 'Wrong because of `A`',
              '2': 'Wrong because of `C`',
            },
            options: ['Opt A', 'Opt B', 'Opt C'],
            orderNo: 0,
            points: 1,
            question: 'Prompt?',
            questionType: 'single',
            quizId: 'pack-1',
            wrongCount: 0,
          },
        },
        selected: [1],
        selectionHint: 'Pick one',
        showInlineExplanations: true,
      },
    });
    const notes = wrapper.findAll('[data-testid="quiz-inline-wrong-note"]');
    expect(notes).toHaveLength(2);
    expect(notes[0]?.find('code').text()).toBe('A');
    expect(notes[1]?.find('code').text()).toBe('C');
  });

  it('renders numbered code lines and inline trace annotations in QuizCodeTraceBlock', () => {
    const wrapper = mount(QuizCodeTraceBlock, {
      props: {
        code: 'line1\nline2\nline3',
        showTrace: true,
        trace: [{ line: 2, note: 'Watch `prefix` here' }],
      },
    });
    const traceEl = wrapper.get('[data-testid="quiz-trace"]');
    expect(traceEl.text()).toContain('↳');
    expect(traceEl.get('[data-testid="quiz-trace-note"] code').text()).toBe(
      'prefix',
    );
    expect(wrapper.findAll('[data-slot="code-block-line"]')).toHaveLength(3);
  });

  it('parses and serializes kind=code|multi session filter safely', () => {
    expect(parsePlaySessionOptions({ kind: 'code' }).kind).toBe('code');
    expect(parsePlaySessionOptions({ kind: 'multi' }).kind).toBe('multi');
    expect(parsePlaySessionOptions({ kind: 'invalid' }).kind).toBeUndefined();
    expect(buildPlayQueryParams({ kind: 'code' }).kind).toBe('code');
  });
});

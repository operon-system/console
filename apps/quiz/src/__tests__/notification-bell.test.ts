import { mount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import QuizNotificationBell from '../components/QuizNotificationBell.vue';
import { useQuizSpeech } from '../composables/useQuizSpeech';
import { useQuizNotificationStore } from '../stores/notification';
import { QUIZ_STANDALONE_KEY } from '../utils/onboarding';
import * as speechUtils from '../utils/speech';

describe('quiz notification bell and store', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.restoreAllMocks();
  });

  it('persists, deduplicates by id, marks read, and clears notifications', () => {
    const store = useQuizNotificationStore();
    store.push({
      channels: ['in-app'],
      id: 'quiz-voice-missing-vi',
      severity: 'warning',
      state: { action: 'voice-guide' },
      title: 'Missing VI voice',
    });
    expect(store.items).toHaveLength(1);
    store.push({
      channels: ['in-app'],
      id: 'quiz-voice-missing-vi',
      severity: 'warning',
      state: { action: 'voice-guide' },
      title: 'Missing VI voice (updated)',
    });

    expect(store.items).toHaveLength(1);
    expect(store.items[0]?.title).toBe('Missing VI voice (updated)');
    expect(store.unreadCount).toBe(1);

    store.markRead('quiz-voice-missing-vi');
    expect(store.unreadCount).toBe(0);

    store.push({
      channels: ['in-app'],
      id: 'second',
      severity: 'info',
      title: 'Second notice',
    });
    store.markAllRead();
    expect(store.unreadCount).toBe(0);

    store.remove('second');
    expect(store.items).toHaveLength(1);

    store.clear();
    expect(store.items).toHaveLength(0);
  });

  it('renders Bell only in standalone mode and skips duplicating host Bell when embedded', async () => {
    const pinia = createPinia();
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ component: { template: '<div />' }, path: '/' }],
    });
    await router.push('/');
    await router.isReady();

    const embedded = mount(QuizNotificationBell, {
      global: {
        plugins: [pinia, router],
        provide: { [QUIZ_STANDALONE_KEY]: false },
      },
    });
    expect(
      embedded.find('[data-testid="quiz-notification-bell"]').exists(),
    ).toBe(false);
    embedded.unmount();

    const standalone = mount(QuizNotificationBell, {
      global: {
        plugins: [pinia, router],
        provide: { [QUIZ_STANDALONE_KEY]: true },
      },
    });
    expect(
      standalone.find('[data-testid="quiz-notification-bell"]').exists(),
    ).toBe(true);
    standalone.unmount();
  });

  it('pushes missing Vietnamese voice notice to kernel.notifications inbox', async () => {
    const pushSpy = vi.fn().mockResolvedValue(null);
    const mockKernel = createMockKernel({
      notifications: {
        getPermission: async () => 'default',
        platform: 'web',
        push: pushSpy,
        requestPermission: async () => 'default',
      },
    });
    vi.spyOn(speechUtils, 'isSpeechSupported').mockReturnValue(true);
    vi.spyOn(speechUtils, 'needsUserGestureForSpeech').mockReturnValue(false);
    vi.spyOn(speechUtils, 'speakText').mockImplementation(
      (_text, _lang, _onEnd, opts) => {
        opts?.onMissingVoice?.('vi-VN');
        return false;
      },
    );

    const Harness = defineComponent({
      setup() {
        const speech = useQuizSpeech(vi.fn(), () => 'vi-VN');
        return { speech };
      },
      render() {
        return h('div');
      },
    });

    const wrapper = mount(Harness, {
      global: {
        provide: { [KERNEL_INJECTION_KEY]: mockKernel },
      },
    });
    wrapper.vm.speech.speakQuestion('Câu hỏi 1', ['A', 'B']);
    await nextTick();

    expect(pushSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: ['in-app'],
        id: 'quiz-voice-missing-vi',
        severity: 'warning',
        state: { action: 'voice-guide' },
      }),
    );
    wrapper.unmount();
  });
});

import { mount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { createMockKernel, KERNEL_INJECTION_KEY } from '@operon/kernel';

import { toast } from '@operon-core/shadcn-ui';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import QuizNotificationBell from '../components/QuizNotificationBell.vue';
import { useQuizSpeech } from '../composables/useQuizSpeech';
import { useQuizNotificationStore } from '../stores/notification';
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
        provide: {
          [KERNEL_INJECTION_KEY]: createMockKernel(
            { standalone: false },
            { skipInitialWorkspaceRefresh: true },
          ),
        },
      },
    });
    expect(
      embedded.find('[data-testid="quiz-notification-bell"]').exists(),
    ).toBe(false);
    embedded.unmount();

    const standalone = mount(QuizNotificationBell, {
      global: {
        plugins: [pinia, router],
        provide: {
          [KERNEL_INJECTION_KEY]: createMockKernel(
            { standalone: true },
            { skipInitialWorkspaceRefresh: true },
          ),
        },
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

  it('suppresses repeated Sonner toasts and keeps read state while voice notice exists in bell', async () => {
    const store = useQuizNotificationStore();
    const toastSpy = vi.spyOn(toast, 'info').mockImplementation(() => 1);
    const pushSpy = vi.fn().mockImplementation(async (payload) => {
      store.push(payload);
    });
    const mockKernel = createMockKernel({
      notifications: {
        getPermission: async () => 'default',
        platform: 'web',
        push: pushSpy,
        requestPermission: async () => 'default',
      },
      standalone: true,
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
        provide: {
          [KERNEL_INJECTION_KEY]: mockKernel,
        },
      },
    });

    wrapper.vm.speech.speakQuestion('Câu 1', ['A', 'B']);
    wrapper.vm.speech.speakQuestion('Câu 2', ['A', 'B']);
    wrapper.vm.speech.speakQuestion('Câu 3', ['A', 'B']);
    await nextTick();

    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(store.items).toHaveLength(1);

    store.markRead('quiz-voice-missing-vi');
    expect(store.unreadCount).toBe(0);

    wrapper.vm.speech.speakQuestion('Câu 4', ['A', 'B']);
    await nextTick();

    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(store.unreadCount).toBe(0);

    store.remove('quiz-voice-missing-vi');
    wrapper.vm.speech.speakQuestion('Câu 5', ['A', 'B']);
    await nextTick();

    expect(toastSpy).toHaveBeenCalledTimes(2);
    expect(pushSpy).toHaveBeenCalledTimes(2);

    wrapper.unmount();
  });

  it('suppresses duplicate toast popups for the same unread id while keeping actionLabel', () => {
    const store = useQuizNotificationStore();
    const errorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 1);

    store.push({
      actionLabel: 'Retry',
      body: 'Offline',
      channels: ['in-app', 'toast'],
      id: 'quiz-hub-error',
      severity: 'error',
      title: 'Hub unavailable',
    });
    expect(store.items).toHaveLength(1);

    store.push({
      actionLabel: 'Retry',
      body: 'Still offline',
      channels: ['in-app', 'toast'],
      id: 'quiz-hub-error',
      severity: 'error',
      title: 'Hub unavailable',
    });

    expect(store.items).toHaveLength(1);
    expect(store.items[0]?.actionLabel).toBe('Retry');
    expect(errorSpy).toHaveBeenCalledTimes(1);

    store.markRead('quiz-hub-error');
    store.push({
      channels: ['in-app', 'toast'],
      id: 'quiz-hub-error',
      severity: 'error',
      title: 'Hub unavailable',
    });
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });
});

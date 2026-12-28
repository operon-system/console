import type { KernelContext } from '@operon/kernel';

import { getCurrentInstance, inject, onBeforeUnmount, ref } from 'vue';

import { KERNEL_INJECTION_KEY } from '@operon/kernel';
import { preferences } from '@operon/preferences';

import { toast } from '@operon-core/shadcn-ui';

import { getActivePinia } from 'pinia';

import { $t } from '../locales';
import { useQuizNotificationStore } from '../stores/notification';
import { optionLetter } from '../utils/constants';
import { QUIZ_STANDALONE_KEY } from '../utils/onboarding';
import {
  isSpeechSupported,
  needsUserGestureForSpeech,
  speakText,
  stopSpeech,
} from '../utils/speech';

const AUTO_READ_STORAGE_KEY = 'operon-quiz-auto-read';
const shownSpeechNoticeIds = new Set<string>();

export function isAutoReadEnabled(): boolean {
  try {
    return globalThis.localStorage?.getItem(AUTO_READ_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAutoReadEnabled(enabled: boolean): void {
  try {
    if (enabled) {
      globalThis.localStorage?.setItem(AUTO_READ_STORAGE_KEY, '1');
    } else {
      globalThis.localStorage?.removeItem(AUTO_READ_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode failures.
  }
}

export interface SpeakQuestionOptions {
  isAuto?: boolean;
}

export function useQuizSpeech(
  onOpenVoiceGuide: () => void,
  getPreferredLang?: () => string | undefined,
) {
  const instance = getCurrentInstance();
  const kernel = instance
    ? inject<KernelContext | null>(KERNEL_INJECTION_KEY, null)
    : null;
  const isStandalone = instance ? inject(QUIZ_STANDALONE_KEY, false) : false;
  const speaking = ref(false);
  const autoRead = ref(isAutoReadEnabled());
  const speechAvailable = isSpeechSupported();

  function hasExistingInboxNotice(id: string): boolean {
    if (isStandalone && getActivePinia()) {
      return useQuizNotificationStore().items.some((item) => item.id === id);
    }
    return shownSpeechNoticeIds.has(id);
  }

  function notifySpeechIssue(
    id: string,
    title: string,
    severity: 'info' | 'warning',
    withVoiceGuide: boolean,
    duration: number,
  ) {
    // Avoid spamming Sonner or resetting `isRead` when the notice already lives in the bell.
    if (hasExistingInboxNotice(id)) return;
    shownSpeechNoticeIds.add(id);
    void kernel?.notifications?.push?.({
      channels: ['in-app'],
      id,
      severity,
      state: withVoiceGuide ? { action: 'voice-guide' } : undefined,
      title,
    });
    toast.info(title, {
      ...(withVoiceGuide
        ? {
            action: {
              label: $t('quiz.voiceGuideBtn'),
              onClick: onOpenVoiceGuide,
            },
          }
        : {}),
      duration,
    });
  }

  let pendingGestureSpeech: null | {
    options: readonly string[];
    questionText: string;
  } = null;
  let gestureListenersArmed = false;

  function disarmGestureUnlock() {
    pendingGestureSpeech = null;
    if (!gestureListenersArmed || typeof window === 'undefined') return;
    gestureListenersArmed = false;
    window.removeEventListener('click', handleGestureUnlock);
    window.removeEventListener('keydown', handleGestureUnlock);
  }

  function handleGestureUnlock(event: Event) {
    const target = event.target as Element | null;
    if (
      target?.closest?.(
        '[data-testid="quiz-read-aloud-btn"], [data-testid="quiz-auto-read-btn"]',
      )
    ) {
      disarmGestureUnlock();
      return;
    }
    const pending = pendingGestureSpeech;
    disarmGestureUnlock();
    if (!pending || !autoRead.value || speaking.value) return;
    speakQuestion(pending.questionText, pending.options);
  }

  function armGestureUnlock(questionText: string, options: readonly string[]) {
    pendingGestureSpeech = { options: [...options], questionText };
    if (gestureListenersArmed || typeof window === 'undefined') return;
    gestureListenersArmed = true;
    window.addEventListener('click', handleGestureUnlock, { once: true });
    window.addEventListener('keydown', handleGestureUnlock, { once: true });
  }

  function stopReading() {
    disarmGestureUnlock();
    stopSpeech();
    speaking.value = false;
  }

  function speakQuestion(
    questionText: string,
    options: readonly string[],
    speakOptions?: SpeakQuestionOptions,
  ) {
    if (!questionText) return;
    const isAuto = Boolean(speakOptions?.isAuto);
    if (isAuto && needsUserGestureForSpeech()) {
      armGestureUnlock(questionText, options);
      return;
    }
    disarmGestureUnlock();
    const optsText = options
      .map((opt, idx) => `${optionLetter(idx)}. ${opt}`)
      .join('. ');
    const preferred = getPreferredLang?.()?.trim();
    let lang = preferences.app.locale === 'vi-VN' ? 'vi-VN' : 'en-US';
    if (preferred?.toLowerCase().startsWith('zh')) {
      lang = 'zh-CN';
    }
    speaking.value = speakText(
      `${questionText}. ${optsText}`,
      lang,
      () => {
        speaking.value = false;
      },
      {
        onError: (reason) => {
          if (reason === 'not-allowed') {
            if (isAuto) {
              armGestureUnlock(questionText, options);
              return;
            }
            notifySpeechIssue(
              'quiz-voice-blocked-autoplay',
              $t('quiz.readAloudBlockedAutoplay'),
              'info',
              false,
              6000,
            );
            return;
          }
          notifySpeechIssue(
            'quiz-voice-failed',
            $t('quiz.readAloudFailedReason', { reason }),
            'warning',
            true,
            9000,
          );
        },
        onMissingVoice: (targetLang) => {
          const normalized = targetLang.toLowerCase();
          if (normalized.startsWith('vi')) {
            notifySpeechIssue(
              'quiz-voice-missing-vi',
              $t('quiz.readAloudNoVoice'),
              'warning',
              true,
              8000,
            );
          } else if (normalized.startsWith('zh')) {
            notifySpeechIssue(
              'quiz-voice-missing-zh',
              $t('quiz.readAloudNoZhVoice'),
              'warning',
              true,
              8000,
            );
          }
        },
      },
    );
  }

  function toggleReadAloud(questionText: string, options: readonly string[]) {
    if (speaking.value) {
      stopReading();
      return;
    }
    speakQuestion(questionText, options);
  }

  function toggleAutoRead(questionText?: string, options?: readonly string[]) {
    const next = !autoRead.value;
    autoRead.value = next;
    setAutoReadEnabled(next);
    if (next) {
      if (questionText && !speaking.value) {
        speakQuestion(questionText, options ?? []);
      }
      return;
    }
    stopReading();
  }

  onBeforeUnmount(() => {
    stopReading();
  });

  return {
    autoRead,
    speaking,
    speechAvailable,
    speakQuestion,
    stopReading,
    toggleAutoRead,
    toggleReadAloud,
  };
}

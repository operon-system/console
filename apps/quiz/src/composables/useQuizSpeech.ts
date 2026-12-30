import type { KernelContext } from '@operon/kernel';

import type { PlayQuestionItem } from '../utils/session';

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

export interface StopReadingOptions {
  preserveListening?: boolean;
}

export interface SpeakFeedbackOptions {
  delayMs?: number;
}

function joinSpeechSentences(parts: readonly string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (/[.!?…]$/.test(part) ? part : `${part}.`))
    .join(' ');
}

/** Build spoken feedback mapped to displayed A/B/C/D order (skips code trace lines). */
export function buildFeedbackSpeech(
  item: PlayQuestionItem,
  isCorrect: boolean,
  includeExplanationWhenCorrect = false,
): string {
  const explanation = item.question.explanation?.trim() ?? '';
  if (isCorrect) {
    return joinSpeechSentences(
      includeExplanationWhenCorrect && explanation
        ? [$t('quiz.correctBadge'), explanation]
        : [$t('quiz.correctBadge')],
    );
  }
  const correctSet = new Set(item.question.correctIndices);
  const answerText = item.optionOrder
    .map((origIdx, displayIdx) => ({
      displayIdx,
      origIdx,
      text: item.question.options[origIdx] ?? '',
    }))
    .filter((entry) => correctSet.has(entry.origIdx) && entry.text)
    .map((entry) => `${optionLetter(entry.displayIdx)}. ${entry.text}`)
    .join('. ');
  const parts: string[] = [$t('quiz.wrongBadge')];
  if (answerText) {
    parts.push(`${$t('quiz.correctAnswer')}: ${answerText}`);
  }
  if (explanation) {
    parts.push(explanation);
  }
  return joinSpeechSentences(parts);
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
  const speakingTarget = ref<'feedback' | 'question' | null>(null);
  const speaking = ref(false);
  const speakingQuestion = ref(false);
  const speakingFeedback = ref(false);
  const autoRead = ref(isAutoReadEnabled());
  const speechAvailable = isSpeechSupported();

  // Tracks per-question listening intent without introducing a new global auto-mode toggle.
  let listeningForCurrent = false;
  let mutedCurrentQuestion = false;

  function setSpeakingTarget(target: 'feedback' | 'question' | null) {
    speakingTarget.value = target;
    speaking.value = target !== null;
    speakingQuestion.value = target === 'question';
    speakingFeedback.value = target === 'feedback';
  }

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

  function resolvePreferredLang(): string {
    const preferred = getPreferredLang?.()?.trim();
    if (preferred?.toLowerCase().startsWith('zh')) {
      return 'zh-CN';
    }
    return preferences.app.locale === 'vi-VN' ? 'vi-VN' : 'en-US';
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
        '[data-testid="quiz-read-aloud-btn"], [data-testid="quiz-auto-read-btn"], [data-testid="quiz-check-btn"], [data-testid="quiz-read-feedback-btn"], [role="radio"]',
      )
    ) {
      disarmGestureUnlock();
      return;
    }
    const pending = pendingGestureSpeech;
    disarmGestureUnlock();
    if (!pending || !autoRead.value || mutedCurrentQuestion || speaking.value) {
      return;
    }
    speakQuestion(pending.questionText, pending.options);
  }

  function armGestureUnlock(questionText: string, options: readonly string[]) {
    pendingGestureSpeech = { options: [...options], questionText };
    if (gestureListenersArmed || typeof window === 'undefined') return;
    gestureListenersArmed = true;
    window.addEventListener('click', handleGestureUnlock, { once: true });
    window.addEventListener('keydown', handleGestureUnlock, { once: true });
  }

  function stopReading(options?: StopReadingOptions) {
    disarmGestureUnlock();
    stopSpeech();
    setSpeakingTarget(null);
    if (!options?.preserveListening) {
      listeningForCurrent = false;
    }
  }

  function stopReadingManually() {
    mutedCurrentQuestion = true;
    stopReading();
  }

  function resetQuestionSpeech() {
    stopReading();
    mutedCurrentQuestion = false;
  }

  function shouldSpeakFeedbackOnCheck(): boolean {
    return !mutedCurrentQuestion && (listeningForCurrent || autoRead.value);
  }

  function speakWithHandlers(
    text: string,
    target: 'feedback' | 'question',
    config?: {
      delayMs?: number;
      onNotAllowed?: () => void;
    },
  ): boolean {
    const started = speakText(
      text,
      resolvePreferredLang(),
      () => {
        if (speakingTarget.value === target) {
          setSpeakingTarget(null);
        }
      },
      {
        delayMs: config?.delayMs,
        onError: (reason) => {
          if (reason === 'not-allowed') {
            if (config?.onNotAllowed) {
              config.onNotAllowed();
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
    setSpeakingTarget(started ? target : null);
    return started;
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
    if (!isAuto) {
      mutedCurrentQuestion = false;
    }
    listeningForCurrent = true;
    const optsText = options
      .map((opt, idx) => `${optionLetter(idx)}. ${opt}`)
      .join('. ');
    speakWithHandlers(`${questionText}. ${optsText}`, 'question', {
      onNotAllowed: isAuto
        ? () => armGestureUnlock(questionText, options)
        : undefined,
    });
  }

  function speakFeedback(feedbackText: string, options?: SpeakFeedbackOptions) {
    if (!feedbackText.trim()) return;
    disarmGestureUnlock();
    mutedCurrentQuestion = false;
    speakWithHandlers(feedbackText, 'feedback', {
      delayMs: options?.delayMs,
    });
  }

  function toggleReadAloud(questionText: string, options: readonly string[]) {
    if (speakingTarget.value === 'question') {
      stopReadingManually();
      return;
    }
    speakQuestion(questionText, options);
  }

  function toggleFeedbackSpeech(feedbackText: string) {
    if (speakingTarget.value === 'feedback') {
      stopReadingManually();
      return;
    }
    speakFeedback(feedbackText);
  }

  function toggleAutoRead(questionText?: string, options?: readonly string[]) {
    const next = !autoRead.value;
    autoRead.value = next;
    setAutoReadEnabled(next);
    if (next) {
      mutedCurrentQuestion = false;
      if (questionText && !speaking.value) {
        speakQuestion(questionText, options ?? []);
      }
      return;
    }
    stopReadingManually();
  }

  onBeforeUnmount(() => {
    stopReading();
  });

  return {
    autoRead,
    resetQuestionSpeech,
    shouldSpeakFeedbackOnCheck,
    speaking,
    speakingFeedback,
    speakingQuestion,
    speechAvailable,
    speakFeedback,
    speakQuestion,
    stopReading,
    stopReadingManually,
    toggleAutoRead,
    toggleFeedbackSpeech,
    toggleReadAloud,
  };
}

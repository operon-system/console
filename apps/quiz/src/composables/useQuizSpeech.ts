import { onBeforeUnmount, ref } from 'vue';

import { preferences } from '@operon/preferences';

import { toast } from '@operon-core/shadcn-ui';

import { $t } from '../locales';
import { optionLetter } from '../utils/constants';
import { isSpeechSupported, speakText, stopSpeech } from '../utils/speech';

const AUTO_READ_STORAGE_KEY = 'operon-quiz-auto-read';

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

export function useQuizSpeech(onOpenVoiceGuide: () => void) {
  const speaking = ref(false);
  const autoRead = ref(isAutoReadEnabled());
  const speechAvailable = isSpeechSupported();

  function stopReading() {
    stopSpeech();
    speaking.value = false;
  }

  function speakQuestion(questionText: string, options: readonly string[]) {
    if (!questionText) return;
    const optsText = options
      .map((opt, idx) => `${optionLetter(idx)}. ${opt}`)
      .join('. ');
    const lang = preferences.app.locale === 'vi-VN' ? 'vi-VN' : 'en-US';
    speaking.value = speakText(
      `${questionText}. ${optsText}`,
      lang,
      () => {
        speaking.value = false;
      },
      {
        onError: (reason) => {
          if (reason === 'not-allowed') {
            toast.info($t('quiz.readAloudBlockedAutoplay'), {
              duration: 6000,
            });
            return;
          }
          toast.info($t('quiz.readAloudFailedReason', { reason }), {
            action: {
              label: $t('quiz.voiceGuideBtn'),
              onClick: onOpenVoiceGuide,
            },
            duration: 9000,
          });
        },
        onMissingVoice: (targetLang) => {
          if (targetLang.toLowerCase().startsWith('vi')) {
            toast.info($t('quiz.readAloudNoVoice'), {
              action: {
                label: $t('quiz.voiceGuideBtn'),
                onClick: onOpenVoiceGuide,
              },
              duration: 8000,
            });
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

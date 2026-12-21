import { onBeforeUnmount, ref } from 'vue';

import { preferences } from '@operon/preferences';

import { toast } from '@operon-core/shadcn-ui';

import { $t } from '../locales';
import { optionLetter } from '../utils/constants';
import { isSpeechSupported, speakText, stopSpeech } from '../utils/speech';

export function useQuizSpeech(onOpenVoiceGuide: () => void) {
  const speaking = ref(false);
  const speechAvailable = isSpeechSupported();

  function stopReading() {
    stopSpeech();
    speaking.value = false;
  }

  function toggleReadAloud(questionText: string, options: readonly string[]) {
    if (speaking.value) {
      stopReading();
      return;
    }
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
        onError: () => {
          toast.info($t('quiz.readAloudFailed'), {
            action: {
              label: $t('quiz.voiceGuideBtn'),
              onClick: onOpenVoiceGuide,
            },
            duration: 8000,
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

  onBeforeUnmount(() => {
    stopReading();
  });

  return {
    speaking,
    speechAvailable,
    stopReading,
    toggleReadAloud,
  };
}

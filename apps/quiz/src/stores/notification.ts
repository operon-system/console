import { ref } from 'vue';

import { createLocalNotificationInbox } from '@operon/layouts';

import { defineStore } from 'pinia';

const STORAGE_KEY = 'operon-quiz-notifications-v1';

export const useQuizNotificationStore = defineStore(
  'quiz-notifications',
  () => {
    const inbox = createLocalNotificationInbox({ storageKey: STORAGE_KEY });
    const voiceGuideOpen = ref<boolean>(false);

    function openVoiceGuide() {
      voiceGuideOpen.value = true;
    }

    return {
      ...inbox,
      openVoiceGuide,
      voiceGuideOpen,
    };
  },
);

import { ref } from 'vue';

import { defineStore } from 'pinia';

export const useHttpErrorStore = defineStore('shell-http-error', () => {
  const message = ref<null | string>(null);

  function setError(raw: string) {
    const clean = raw.replaceAll(/\s+/g, ' ').trim();
    if (clean) {
      message.value = clean;
    }
  }

  function clearError() {
    message.value = null;
  }

  return {
    clearError,
    message,
    setError,
  };
});

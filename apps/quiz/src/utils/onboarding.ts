import type { InjectionKey } from 'vue';

export const QUIZ_STANDALONE_KEY: InjectionKey<boolean> =
  Symbol('quiz:standalone');

export const ONBOARDING_STORAGE_KEY = 'operon-quiz-onboarding:v1';

export function hasSeenOnboarding(): boolean {
  try {
    return globalThis.localStorage?.getItem(ONBOARDING_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingSeen(): void {
  try {
    globalThis.localStorage?.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

import { $t, createMicroAppLocales, i18n } from '@operon/locales';
import { preferences } from '@operon/preferences';

import defaultQuizEn from './langs/en-US/quiz.json';

i18n.global.mergeLocaleMessage('en-US', { quiz: defaultQuizEn });

export const { setupAppLocales, setupStandaloneI18n } = createMicroAppLocales(
  'quiz',
  import.meta.glob('./langs/**/*.json'),
  { getDefaultLocale: () => preferences.app.locale },
);

export { $t };

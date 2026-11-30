import { $t, createMicroAppLocales, i18n } from '@operon/locales';
import { preferences } from '@operon/preferences';

import defaultTasksEn from './langs/en-US/tasks.json';

// Seed en-US baseline synchronously so fallback $t() resolves in isolated component mounts/tests
i18n.global.mergeLocaleMessage('en-US', { tasks: defaultTasksEn });

export const { setupAppLocales, setupStandaloneI18n } = createMicroAppLocales(
  'tasks',
  import.meta.glob('./langs/**/*.json'),
  { getDefaultLocale: () => preferences.app.locale },
);

export { $t };

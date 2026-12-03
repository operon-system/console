import { $t, createMicroAppLocales, i18n } from '@operon/locales';
import { preferences } from '@operon/preferences';

import defaultSystemEn from './langs/en-US/system.json';

i18n.global.mergeLocaleMessage('en-US', { system: defaultSystemEn });

export const { setupAppLocales, setupStandaloneI18n } = createMicroAppLocales(
  'system',
  import.meta.glob('./langs/**/*.json'),
  { getDefaultLocale: () => preferences.app.locale },
);

export { $t };

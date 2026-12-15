import { $t, createMicroAppLocales, loadLocaleMessages } from '@operon/locales';
import { preferences } from '@operon/preferences';

export const { setupAppLocales, setupStandaloneI18n } = createMicroAppLocales(
  'landing',
  import.meta.glob('./langs/**/*.json'),
  { getDefaultLocale: () => preferences.app.locale || 'en-US' },
);

export { $t, loadLocaleMessages };

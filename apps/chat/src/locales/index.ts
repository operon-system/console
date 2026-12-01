import type { App } from 'vue';

import type { SupportedLanguagesType } from '@operon/locales';

import {
  $t,
  setupI18n as coreSetup,
  loadLocalesMapFromDir,
  registerLocaleMessages,
} from '@operon/locales';
import { preferences } from '@operon/preferences';

const APP_LOCALE_ID = 'chat';

const modules = import.meta.glob('./langs/**/*.json');

const localesMap = loadLocalesMapFromDir(
  /\.\/langs\/([^/]+)\/(.*)\.json$/,
  modules,
);

let registeredPromise: null | Promise<void> = null;

async function loadMessages(lang: SupportedLanguagesType) {
  const appLocaleMessages = await localesMap[lang]?.();
  return appLocaleMessages?.default;
}

export async function setupAppLocales() {
  if (!registeredPromise) {
    registeredPromise = registerLocaleMessages(APP_LOCALE_ID, loadMessages);
  }
  await registeredPromise;
}

export const ensureAppLocales = setupAppLocales;

export async function setupStandaloneI18n(app: App) {
  await coreSetup(app, {
    defaultLocale: preferences.app.locale,
    loadMessages,
    missingWarn: !import.meta.env.PROD,
  });
}

export { $t };

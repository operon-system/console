import type { SchemaSelectOption } from '@operon/common-ui';

import { $t } from '../../locales';

export const STATIC_LANGUAGE_OPTIONS: readonly SchemaSelectOption[] = [
  { label: 'English (US) \u00B7 en-US', value: 'en-US' },
  { label: 'English (UK) \u00B7 en-GB', value: 'en-GB' },
  { label: 'Ti\u1EBFng Vi\u1EC7t \u00B7 vi-VN', value: 'vi-VN' },
  { label: '\u65E5\u672C\u8A9E \u00B7 ja-JP', value: 'ja-JP' },
  { label: '\uD55C\uAD6D\uC5B4 \u00B7 ko-KR', value: 'ko-KR' },
  { label: 'Deutsch \u00B7 de-DE', value: 'de-DE' },
  { label: 'Fran\u00E7ais \u00B7 fr-FR', value: 'fr-FR' },
  { label: 'Espa\u00F1ol \u00B7 es-ES', value: 'es-ES' },
  { label: 'Portugu\u00EAs (BR) \u00B7 pt-BR', value: 'pt-BR' },
  { label: '\u4E2D\u6587 (\u7B80\u4F53) \u00B7 zh-CN', value: 'zh-CN' },
];

export const LOCALE_DEFAULTS: Record<
  string,
  { acceptLang: string; timezone: string }
> = {
  'de-DE': {
    acceptLang: 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
    timezone: 'Europe/Berlin',
  },
  'en-GB': {
    acceptLang: 'en-GB,en-US;q=0.9,en;q=0.8',
    timezone: 'Europe/London',
  },
  'en-US': {
    acceptLang: 'en-US,en;q=0.9',
    timezone: 'America/New_York',
  },
  'es-ES': {
    acceptLang: 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
    timezone: 'Europe/Berlin',
  },
  'fr-FR': {
    acceptLang: 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
    timezone: 'Europe/Paris',
  },
  'ja-JP': {
    acceptLang: 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7',
    timezone: 'Asia/Tokyo',
  },
  'ko-KR': {
    acceptLang: 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
    timezone: 'Asia/Seoul',
  },
  'pt-BR': {
    acceptLang: 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    timezone: 'America/New_York',
  },
  'vi-VN': {
    acceptLang: 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
    timezone: 'Asia/Ho_Chi_Minh',
  },
  'zh-CN': {
    acceptLang: 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
    timezone: 'Asia/Shanghai',
  },
};

const COUNTRY_TO_LOCALE: Record<string, string> = {
  AU: 'en-US',
  BR: 'pt-BR',
  CA: 'en-US',
  CN: 'zh-CN',
  DE: 'de-DE',
  ES: 'es-ES',
  FR: 'fr-FR',
  GB: 'en-GB',
  HK: 'zh-CN',
  JP: 'ja-JP',
  KR: 'ko-KR',
  SG: 'en-US',
  TW: 'zh-CN',
  UK: 'en-GB',
  US: 'en-US',
  VN: 'vi-VN',
};

const COUNTRY_TIMEZONES: Record<string, string> = {
  AU: 'Australia/Sydney',
  SG: 'Asia/Singapore',
};

export function getTimezoneOptions(): SchemaSelectOption[] {
  return [
    { label: $t('browsers.timezone_auto'), value: '__auto__' },
    { label: 'Asia/Ho_Chi_Minh (UTC+7)', value: 'Asia/Ho_Chi_Minh' },
    { label: 'Asia/Bangkok (UTC+7)', value: 'Asia/Bangkok' },
    { label: 'Asia/Singapore (UTC+8)', value: 'Asia/Singapore' },
    { label: 'Asia/Shanghai (UTC+8)', value: 'Asia/Shanghai' },
    { label: 'Asia/Tokyo (UTC+9)', value: 'Asia/Tokyo' },
    { label: 'Asia/Seoul (UTC+9)', value: 'Asia/Seoul' },
    { label: 'America/New_York (EST)', value: 'America/New_York' },
    { label: 'America/Chicago (CST)', value: 'America/Chicago' },
    { label: 'America/Denver (MST)', value: 'America/Denver' },
    { label: 'America/Los_Angeles (PST)', value: 'America/Los_Angeles' },
    { label: 'Europe/London (GMT)', value: 'Europe/London' },
    { label: 'Europe/Berlin (CET)', value: 'Europe/Berlin' },
    { label: 'Europe/Paris (CET)', value: 'Europe/Paris' },
    { label: 'Australia/Sydney (AEST)', value: 'Australia/Sydney' },
  ];
}

export function getStaticLanguageOptions(): readonly SchemaSelectOption[] {
  return STATIC_LANGUAGE_OPTIONS;
}

export function getLanguageOptions(): SchemaSelectOption[] {
  return [
    { label: $t('browsers.lang_auto'), value: '__auto__' },
    ...STATIC_LANGUAGE_OPTIONS,
  ];
}

export function getAcceptLangOptions(): SchemaSelectOption[] {
  return Object.values(LOCALE_DEFAULTS).map((entry) => ({
    label: entry.acceptLang,
    value: entry.acceptLang,
  }));
}

export function resolveLanguagePreset(
  lang: string,
): null | { acceptLang: string; lang: string; timezone: string } {
  const clean = lang.trim();
  const defaults = LOCALE_DEFAULTS[clean];
  if (!defaults) return null;
  return {
    acceptLang: defaults.acceptLang,
    lang: clean,
    timezone: defaults.timezone,
  };
}

export function resolveProxyCountryPreset(
  country?: null | string,
): null | { acceptLang: string; lang: string; timezone: string } {
  const code = String(country ?? '')
    .trim()
    .toUpperCase();
  if (!code) return null;
  const lang = COUNTRY_TO_LOCALE[code];
  if (!lang) return null;
  const defaults = LOCALE_DEFAULTS[lang];
  if (!defaults) return null;
  return {
    acceptLang: defaults.acceptLang,
    lang,
    timezone: COUNTRY_TIMEZONES[code] ?? defaults.timezone,
  };
}

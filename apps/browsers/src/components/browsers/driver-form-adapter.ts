import type {
  SchemaFieldContext,
  SchemaFieldDef,
  SchemaSelectOption,
} from '@operon/common-ui';

import type {
  DriverCapabilitySchema,
  DriverSchemaField,
} from '../../api/browsers';

import { Dices } from '@lucide/vue';

import { $t } from '../../locales';

export const VIEWPORT_PRESET_SPECS: Array<{
  dpr?: string;
  h: number;
  label: string;
  w: number;
}> = [
  { h: 1080, label: '1920 × 1080 (Full HD)', w: 1920 },
  { h: 1440, label: '2560 × 1440 (2K QHD)', w: 2560 },
  { h: 900, label: '1600 × 900 (HD+)', w: 1600 },
  { h: 864, label: '1536 × 864 (Laptop)', w: 1536 },
  { h: 768, label: '1366 × 768 (Compact)', w: 1366 },
  { dpr: '2', h: 900, label: '1440 × 900 (macOS Retina)', w: 1440 },
  { dpr: '2', h: 982, label: '1512 × 982 (MacBook Pro 14")', w: 1512 },
  { dpr: '2', h: 1117, label: '1728 × 1117 (MacBook Pro 16")', w: 1728 },
  { dpr: '2', h: 1600, label: '2560 × 1600 (Retina 16")', w: 2560 },
];

const APPLE_VIEWPORTS = new Set([
  '1440x900',
  '1512x982',
  '1728x1117',
  '2560x1600',
]);
const NON_APPLE_VIEWPORTS = new Set([
  '1366x768',
  '1536x864',
  '1600x900',
  '1920x1080',
  '2560x1440',
]);

export function hasFingerprintHardwareMismatch(
  form: Record<string, any>,
): boolean {
  const os = String(form.fp__osPlatform || '__auto__');
  if (os === '__auto__') return false;
  const dpr = String(form.fp__devicePixelRatio || '__auto__');
  const vp = String(form.viewportPreset || '__auto__');
  if (os === 'macos') {
    if (dpr !== '__auto__' && dpr !== '2') return true;
    return NON_APPLE_VIEWPORTS.has(vp);
  }
  if (os === 'windows' || os === 'linux') {
    if (dpr === '2') return true;
    return APPLE_VIEWPORTS.has(vp);
  }
  return false;
}

export function hasManualLocaleOrTimezone(form: Record<string, any>): boolean {
  const tz = String(form.timezone ?? '').trim();
  const lang = String(form.fp__lang ?? '').trim();
  const acceptLang = String(form.fp__acceptLang ?? '').trim();
  return Boolean(
    (tz && tz !== '__auto__') || (lang && lang !== '__auto__') || acceptLang,
  );
}

export function resolveViewportPresetValue(
  width?: null | number | string,
  height?: null | number | string,
): string {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return '__auto__';
  }
  const matched = VIEWPORT_PRESET_SPECS.find((p) => p.w === w && p.h === h);
  return matched ? `${matched.w}x${matched.h}` : '__custom__';
}

export function getViewportPresetOptions(): SchemaSelectOption[] {
  return [
    { label: $t('browsers.detail_auto'), value: '__auto__' },
    ...VIEWPORT_PRESET_SPECS.map((p) => ({
      label: p.label,
      value: `${p.w}x${p.h}`,
    })),
    { label: $t('browsers.preset_custom'), value: '__custom__' },
  ];
}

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

const STATIC_LANGUAGE_OPTIONS: readonly SchemaSelectOption[] = [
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

const LOCALE_DEFAULTS: Record<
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

const FINGERPRINT_FIELD_ORDER: Record<string, number> = {
  fp__brand: 30,
  fp__deviceMemoryGb: 90,
  fp__devicePixelRatio: 60,
  fp__disableSpoofing: 100,
  fp__hardwareConcurrency: 40,
  fp__osPlatform: 10,
  fp__osVersion: 20,
  fp__screenHeight: 72,
  fp__screenWidth: 70,
  fp__seed: 80,
  viewportPreset: 50,
};

export function sortFingerprintSchemaFields(
  fields: SchemaFieldDef[],
): SchemaFieldDef[] {
  return fields.toSorted((a, b) => {
    const orderA = FINGERPRINT_FIELD_ORDER[a.name] ?? 200;
    const orderB = FINGERPRINT_FIELD_ORDER[b.name] ?? 200;
    return orderA - orderB;
  });
}

function resolveNumericPlaceholder(key: string): string | undefined {
  if (key === 'seed') return $t('browsers.field_seed_ph');
  if (key === 'screenWidth' || key === 'screenHeight') {
    return $t('browsers.detail_auto');
  }
  return undefined;
}

export const FALLBACK_DRIVER_SCHEMA: DriverCapabilitySchema = {
  engine: 'chromium',
  fields: [
    {
      cliFlag: '--fingerprint-platform',
      defaultValue: 'windows',
      group: 'core',
      key: 'osPlatform',
      label: 'OS platform',
      options: [
        { label: 'Windows', value: 'windows' },
        { label: 'macOS', value: 'macos' },
        { label: 'Linux', value: 'linux' },
      ],
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      defaultValue: 'proxy_shielded',
      group: 'core',
      key: 'webrtcMode',
      label: 'WebRTC mode',
      options: [
        { label: 'Proxy Shielded', value: 'proxy_shielded' },
        { label: 'Disabled', value: 'disabled' },
        { label: 'Default', value: 'default' },
      ],
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      cliFlag: '--fingerprint-brand',
      defaultValue: 'Chrome',
      group: 'core',
      key: 'brand',
      label: 'Browser brand',
      options: [
        { label: 'Chrome', value: 'Chrome' },
        { label: 'Edge', value: 'Edge' },
        { label: 'Opera', value: 'Opera' },
        { label: 'Vivaldi', value: 'Vivaldi' },
      ],
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      cliFlag: '--fingerprint-hardware-concurrency',
      defaultValue: '8',
      group: 'core',
      key: 'hardwareConcurrency',
      label: 'CPU cores',
      options: [
        { label: '4', value: '4' },
        { label: '6', value: '6' },
        { label: '8', value: '8' },
        { label: '10', value: '10' },
        { label: '12', value: '12' },
        { label: '16', value: '16' },
      ],
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      cliFlag: '--window-size',
      group: 'core',
      key: 'screenWidth',
      label: 'Screen width',
      max: 7680,
      min: 320,
      readOnly: false,
      storage: 'typed',
      widget: 'number',
    },
    {
      cliFlag: '--window-size',
      group: 'core',
      key: 'screenHeight',
      label: 'Screen height',
      max: 4320,
      min: 320,
      readOnly: false,
      storage: 'typed',
      widget: 'number',
    },
    {
      cliFlag: '--lang',
      group: 'locale',
      key: 'lang',
      label: 'Language',
      options: STATIC_LANGUAGE_OPTIONS.slice(0, 6),
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      cliFlag: '--accept-lang',
      group: 'locale',
      key: 'acceptLang',
      label: 'Accept-Language',
      options: Object.values(LOCALE_DEFAULTS).map((d) => ({
        label: d.acceptLang,
        value: d.acceptLang,
      })),
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      cliFlag: '--disable-spoofing',
      defaultValue: [],
      group: 'spoofing',
      key: 'disableSpoofing',
      label: 'Disable spoofing targets',
      options: [
        { label: 'Font', value: 'font' },
        { label: 'Audio', value: 'audio' },
        { label: 'Canvas', value: 'canvas' },
        { label: 'ClientRects', value: 'clientrects' },
        { label: 'GPU', value: 'gpu' },
      ],
      readOnly: false,
      storage: 'typed',
      widget: 'multi_toggle',
    },
    {
      cliFlag: '--fingerprint-platform-version',
      group: 'advanced',
      key: 'osVersion',
      label: 'OS version',
      options: [
        { label: '15.0.0 (Windows 11 24H2)', value: '15.0.0' },
        { label: '14.0.0 (Windows 11 23H2)', value: '14.0.0' },
        { label: '10.0.0 (Windows 10)', value: '10.0.0' },
        { label: '15.3.0 (macOS Sequoia)', value: '15.3.0' },
        { label: '14.7.0 (macOS Sonoma)', value: '14.7.0' },
        { label: '6.8.0 (Linux Ubuntu LTS)', value: '6.8.0' },
      ],
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      cliFlag: '--force-device-scale-factor',
      defaultValue: '1',
      group: 'advanced',
      key: 'devicePixelRatio',
      label: 'Display scale (DPR)',
      options: [
        { label: '1x', value: '1' },
        { label: '1.25x', value: '1.25' },
        { label: '1.5x', value: '1.5' },
        { label: '2x (Retina)', value: '2' },
      ],
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      cliFlag: '--fingerprint',
      group: 'advanced',
      key: 'seed',
      label: 'PRNG seed',
      min: 1,
      readOnly: false,
      storage: 'typed',
      widget: 'number',
    },
    {
      description: 'Auto (8–32 GB)',
      group: 'advanced',
      key: 'deviceMemoryGb',
      label: 'Memory (GB)',
      readOnly: true,
      storage: 'typed',
      widget: 'readonly',
    },
  ],
  versionFamily: 'lts-144-148',
};

interface DriverFieldUiDescriptor {
  allowAuto?: boolean;
  allowCustom?: boolean;
  domId?: string;
  fullWidth?: boolean;
  helpKey?: string;
  labelKey?: string;
}

const FIELD_UI_CONFIG: Record<string, DriverFieldUiDescriptor> = {
  acceptLang: {
    allowCustom: true,
    domId: 'browser-accept-lang',
    fullWidth: true,
    helpKey: 'browsers.field_accept_lang_help',
    labelKey: 'browsers.field_accept_lang',
  },
  brand: { allowAuto: true, labelKey: 'browsers.field_brand' },
  deviceMemoryGb: {
    helpKey: 'browsers.field_ram_help',
    labelKey: 'browsers.field_ram',
  },
  devicePixelRatio: {
    allowAuto: true,
    helpKey: 'browsers.field_dpr_help',
    labelKey: 'browsers.field_dpr',
  },
  disableSpoofing: {
    fullWidth: true,
    helpKey: 'browsers.field_disable_spoofing_help',
    labelKey: 'browsers.field_disable_spoofing',
  },
  gpuRenderer: { allowCustom: true },
  gpuVendor: { allowCustom: true },
  hardwareConcurrency: { allowAuto: true, labelKey: 'browsers.field_cores' },
  lang: {
    allowAuto: true,
    allowCustom: true,
    domId: 'browser-lang',
    fullWidth: true,
    helpKey: 'browsers.field_lang_help',
    labelKey: 'browsers.field_lang',
  },
  osPlatform: { allowAuto: true, labelKey: 'browsers.field_os' },
  osVersion: {
    allowAuto: true,
    allowCustom: true,
    domId: 'browser-os-version',
    labelKey: 'browsers.field_os_version',
  },
  screenHeight: {
    domId: 'browser-res-h',
    labelKey: 'browsers.field_screen_height',
  },
  screenWidth: {
    domId: 'browser-res-w',
    labelKey: 'browsers.field_screen_width',
  },
  seed: {
    domId: 'browser-seed',
    helpKey: 'browsers.field_seed_help',
    labelKey: 'browsers.field_seed',
  },
  webrtcMode: {
    helpKey: 'browsers.field_webrtc_help',
    labelKey: 'browsers.field_webrtc',
  },
};

export function toDriverFieldFormName(field: DriverSchemaField): string {
  return field.storage === 'custom_param'
    ? `custom__${field.key}`
    : `fp__${field.key}`;
}

function resolveFieldTestId(field: DriverSchemaField): string {
  if (field.key === 'disableSpoofing') return 'fp-spoof';
  if (field.storage === 'custom_param') return `fp-custom-${field.key}`;
  return `fp-${field.key}`;
}

const SPOOF_LABEL_KEYS: Record<string, string> = {
  audio: 'browsers.spoof_audio',
  canvas: 'browsers.spoof_canvas',
  clientrects: 'browsers.spoof_clientrects',
  font: 'browsers.spoof_font',
  gpu: 'browsers.spoof_gpu',
};

export function resolveSpoofTargetLabel(target: string): string {
  const key = SPOOF_LABEL_KEYS[target];
  return key ? $t(key) : target;
}

function filterOsVersionOptions(
  options: SchemaSelectOption[],
  osPlatform: string,
): SchemaSelectOption[] {
  if (!osPlatform || osPlatform === '__auto__') return options;
  const token = osPlatform === 'macos' ? 'macos' : osPlatform;
  const filtered = options.filter((o) => o.label.toLowerCase().includes(token));
  return filtered.length > 0 ? filtered : options;
}

function withAutoOption(
  key: string,
  options: SchemaSelectOption[],
): SchemaSelectOption[] {
  if (!FIELD_UI_CONFIG[key]?.allowAuto) return options;
  if (options.some((o) => o.value === '__auto__')) return options;
  const autoLabel =
    key === 'lang' ? $t('browsers.lang_auto') : $t('browsers.detail_auto');
  return [{ label: autoLabel, value: '__auto__' }, ...options];
}

export function mapDriverFieldToSchemaDef(
  field: DriverSchemaField,
  extra?: {
    visibleWhen?: (ctx: SchemaFieldContext) => boolean;
  },
): SchemaFieldDef {
  const ui = FIELD_UI_CONFIG[field.key];
  const formName = toDriverFieldFormName(field);
  const id =
    ui?.domId ??
    (field.storage === 'custom_param'
      ? `browser-custom-${field.key}`
      : `browser-fp-${field.key}`);
  const testId = resolveFieldTestId(field);
  const label = ui?.labelKey ? $t(ui.labelKey) : field.label;
  const help =
    field.deprecated ||
    (ui?.helpKey ? $t(ui.helpKey) : field.description || undefined);

  if (field.widget === 'readonly') {
    return {
      colSpan: 1,
      component: 'BadgeValue',
      componentProps: { variant: 'secondary' },
      formatValue: (_record, ctx) => {
        const current = ctx.form[formName];
        return current ? `${current} GB` : $t('browsers.field_ram_auto_hint');
      },
      help,
      id,
      label,
      name: formName,
      readOnly: true,
      testId,
      visibleWhen: extra?.visibleWhen,
    };
  }

  let component: SchemaFieldDef['component'] = 'Input';
  let componentProps: SchemaFieldDef['componentProps'] = {};
  if (field.widget === 'select') {
    component = 'Select';
    const baseOpts = field.options ?? [];
    const allowAuto = Boolean(ui?.allowAuto);
    componentProps =
      field.key === 'osVersion'
        ? (ctx) => ({
            allowCustom: true,
            nullableSentinel: '__auto__',
            options: withAutoOption(
              field.key,
              filterOsVersionOptions(
                baseOpts,
                String(ctx.form.fp__osPlatform || '__auto__'),
              ),
            ),
          })
        : {
            allowCustom: Boolean(ui?.allowCustom),
            nullableSentinel: allowAuto ? '__auto__' : undefined,
            options: withAutoOption(field.key, baseOpts),
          };
  } else if (field.widget === 'multi_toggle') {
    component = 'ToggleGroup';
    const mappedOptions = (field.options ?? []).map((opt) => ({
      ...opt,
      label:
        field.key === 'disableSpoofing'
          ? resolveSpoofTargetLabel(String(opt.value))
          : opt.label,
    }));
    componentProps = {
      multiple: true,
      options: mappedOptions,
      testId,
    };
  } else if (field.widget === 'number') {
    component = 'InputNumber';
  } else if (field.widget === 'switch') {
    component = 'Switch';
  }

  const isFullWidth =
    field.widget === 'multi_toggle' ||
    field.storage === 'custom_param' ||
    Boolean(ui?.fullWidth);

  return {
    colSpan: isFullWidth ? 2 : 1,
    component,
    componentProps,
    defaultValue: field.defaultValue ?? undefined,
    help,
    id,
    inlineAction:
      field.key === 'seed'
        ? {
            icon: Dices,
            label: () => $t('browsers.randomize_seed'),
            onClick: (_ctx, setValue) => {
              setValue(Math.floor(100_000 + Math.random() * 9_000_000));
            },
            testId: 'fp-seed-randomize',
          }
        : undefined,
    label,
    name: formName,
    placeholder: resolveNumericPlaceholder(field.key),
    onValueChange: (val, { form, setFieldValue }) => {
      if (field.key === 'osPlatform') {
        const os = String(val || '__auto__');
        if (os === '__auto__') {
          setFieldValue('fp__osVersion', '__auto__');
          setFieldValue('fp__devicePixelRatio', '__auto__');
        } else if (os === 'macos') {
          setFieldValue('fp__osVersion', '15.3.0');
          setFieldValue('fp__devicePixelRatio', '2');
          if (form.viewportPreset === '1920x1080') {
            setFieldValue('viewportPreset', '1440x900');
            setFieldValue('fp__screenWidth', 1440);
            setFieldValue('fp__screenHeight', 900);
          }
        } else if (os === 'linux') {
          setFieldValue('fp__osVersion', '6.8.0');
          setFieldValue('fp__devicePixelRatio', '1');
        } else {
          setFieldValue('fp__osVersion', '15.0.0');
          setFieldValue('fp__devicePixelRatio', '1');
        }
      } else if (field.key === 'lang' && typeof val === 'string') {
        const preset = LOCALE_DEFAULTS[val];
        if (preset) {
          setFieldValue('fp__acceptLang', preset.acceptLang);
          if (!form.timezone) {
            setFieldValue('timezone', preset.timezone);
          }
        }
      }
    },
    rules: (value) => {
      if (value === undefined || value === null || value === '') return true;
      if (field.widget !== 'number') return true;
      const num = Number(value);
      if (field.key === 'seed' && (!Number.isInteger(num) || num <= 0)) {
        return $t('browsers.validation_seed_invalid');
      }
      if (
        (field.key === 'screenWidth' || field.key === 'screenHeight') &&
        (!Number.isFinite(num) || num < 320)
      ) {
        return $t('browsers.validation_screen_invalid');
      }
      if (
        typeof field.min === 'number' &&
        (!Number.isFinite(num) || num < field.min)
      ) {
        return `Minimum ${field.min}`;
      }
      if (
        typeof field.max === 'number' &&
        (!Number.isFinite(num) || num > field.max)
      ) {
        return `Maximum ${field.max}`;
      }
      return true;
    },
    testId,
    visibleWhen: extra?.visibleWhen,
  };
}

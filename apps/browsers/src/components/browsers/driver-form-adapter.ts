import type {
  SchemaFieldContext,
  SchemaFieldDef,
  SchemaSelectOption,
} from '@operon/common-ui';

import type { DriverCapabilitySchema, DriverSchemaField } from '../../api/browsers';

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

const LOCALE_DEFAULTS: Record<string, { acceptLang: string; timezone: string }> =
  {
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
      options: [
        { label: 'English (US) · en-US', value: 'en-US' },
        { label: 'English (UK) · en-GB', value: 'en-GB' },
        { label: 'Tiếng Việt · vi-VN', value: 'vi-VN' },
        { label: '日本語 · ja-JP', value: 'ja-JP' },
        { label: '한국어 · ko-KR', value: 'ko-KR' },
        { label: 'Deutsch · de-DE', value: 'de-DE' },
      ],
      readOnly: false,
      storage: 'typed',
      widget: 'select',
    },
    {
      cliFlag: '--accept-lang',
      group: 'locale',
      key: 'acceptLang',
      label: 'Accept-Language',
      options: [
        { label: 'en-US,en;q=0.9', value: 'en-US,en;q=0.9' },
        {
          label: 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
          value: 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        {
          label: 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7',
          value: 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      ],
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
      description: 'Auto-derived (8/16/32 GB) from seed',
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

const FIELD_DOM_IDS: Record<string, string> = {
  acceptLang: 'browser-accept-lang',
  lang: 'browser-lang',
  osVersion: 'browser-os-version',
  screenHeight: 'browser-res-h',
  screenWidth: 'browser-res-w',
  seed: 'browser-seed',
};

const ALLOW_CUSTOM_KEYS = new Set([
  'acceptLang',
  'gpuRenderer',
  'gpuVendor',
  'lang',
  'osVersion',
]);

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

function resolveFieldLabel(field: DriverSchemaField): string {
  switch (field.key) {
    case 'acceptLang': {
      return $t('browsers.field_accept_lang');
    }
    case 'brand': {
      return $t('browsers.field_brand');
    }
    case 'deviceMemoryGb': {
      return $t('browsers.field_ram');
    }
    case 'devicePixelRatio': {
      return $t('browsers.field_dpr');
    }
    case 'disableSpoofing': {
      return $t('browsers.field_disable_spoofing');
    }
    case 'hardwareConcurrency': {
      return $t('browsers.field_cores');
    }
    case 'lang': {
      return $t('browsers.field_lang');
    }
    case 'osPlatform': {
      return $t('browsers.field_os');
    }
    case 'osVersion': {
      return $t('browsers.field_os_version');
    }
    case 'seed': {
      return $t('browsers.field_seed');
    }
    case 'webrtcMode': {
      return $t('browsers.field_webrtc');
    }
    default: {
      return field.label;
    }
  }
}

function filterOsVersionOptions(
  options: SchemaSelectOption[],
  osPlatform: string,
): SchemaSelectOption[] {
  const token = osPlatform === 'macos' ? 'macos' : osPlatform;
  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(token),
  );
  return filtered.length > 0 ? filtered : options;
}

const FIELD_HELP_KEYS: Record<string, string> = {
  acceptLang: 'browsers.field_accept_lang_help',
  brand: 'browsers.field_brand_help',
  deviceMemoryGb: 'browsers.field_ram_help',
  devicePixelRatio: 'browsers.field_dpr_help',
  disableSpoofing: 'browsers.field_disable_spoofing_help',
  lang: 'browsers.field_lang_help',
  osVersion: 'browsers.field_os_version_help',
  seed: 'browsers.field_seed_help',
  webrtcMode: 'browsers.field_webrtc_help',
};

function resolveFieldHelp(field: DriverSchemaField): string | undefined {
  if (field.deprecated) return field.deprecated;
  const key = FIELD_HELP_KEYS[field.key];
  if (key) return $t(key);
  return field.description || undefined;
}

export function mapDriverFieldToSchemaDef(
  field: DriverSchemaField,
  extra?: {
    visibleWhen?: (ctx: SchemaFieldContext) => boolean;
  },
): SchemaFieldDef {
  const formName = toDriverFieldFormName(field);
  const id =
    FIELD_DOM_IDS[field.key] ??
    (field.storage === 'custom_param'
      ? `browser-custom-${field.key}`
      : `browser-fp-${field.key}`);
  const testId = resolveFieldTestId(field);
  const help = resolveFieldHelp(field);

  if (field.widget === 'readonly') {
    const badgeHelp =
      [help, field.cliFlag].filter(Boolean).join(' · ') || undefined;
    return {
      colSpan: 1,
      component: 'BadgeValue',
      componentProps: { variant: 'secondary' },
      formatValue: (_record, ctx) => {
        const current = ctx.form[formName];
        return current
          ? `${current} GB`
          : field.description || $t('browsers.field_ram_auto_hint');
      },
      help: badgeHelp,
      id,
      label: resolveFieldLabel(field),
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
    if (field.key === 'osVersion') {
      componentProps = (ctx) => ({
        allowCustom: true,
        options: filterOsVersionOptions(
          baseOpts,
          String(ctx.form.fp__osPlatform || 'windows'),
        ),
      });
    } else if (field.key === 'lang') {
      componentProps = {
        allowCustom: true,
        nullableSentinel: '__auto__',
        options: [
          { label: $t('browsers.lang_auto'), value: '__auto__' },
          ...baseOpts,
        ],
      };
    } else {
      componentProps = {
        allowCustom: ALLOW_CUSTOM_KEYS.has(field.key),
        options: baseOpts,
      };
    }
  } else if (field.widget === 'multi_toggle') {
    component = 'ToggleGroup';
    componentProps = {
      multiple: true,
      options: field.options ?? [],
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
    field.key === 'acceptLang';

  return {
    colSpan: isFullWidth ? 2 : 1,
    component,
    componentProps,
    defaultValue: field.defaultValue ?? undefined,
    help,
    id,
    label: resolveFieldLabel(field),
    name: formName,
    onValueChange: (val, { form, setFieldValue }) => {
      if (field.key === 'osPlatform') {
        const os = String(val || 'windows');
        if (os === 'macos') {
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

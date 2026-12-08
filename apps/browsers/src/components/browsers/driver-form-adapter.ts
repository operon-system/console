import type { SchemaFieldContext, SchemaFieldDef } from '@operon/common-ui';

import type { DriverCapabilitySchema, DriverSchemaField } from '../../api/browsers';

import { $t } from '../../locales';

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
      readOnly: false,
      storage: 'typed',
      widget: 'text',
    },
    {
      cliFlag: '--accept-lang',
      group: 'locale',
      key: 'acceptLang',
      label: 'Accept-Language',
      readOnly: false,
      storage: 'typed',
      widget: 'text',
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
      readOnly: false,
      storage: 'typed',
      widget: 'text',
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

const FIELD_PLACEHOLDERS: Record<string, string> = {
  acceptLang: 'en-US,en;q=0.9',
  gpuRenderer: 'ANGLE (NVIDIA GeForce RTX 3060)',
  gpuVendor: 'Google Inc. (NVIDIA)',
  lang: 'Auto (e.g. en-US)',
  osVersion: '15.0.0',
  screenHeight: '1080',
  screenWidth: '1920',
  seed: 'Auto',
};

export function toDriverFieldFormName(field: DriverSchemaField): string {
  return field.storage === 'custom_param'
    ? `custom__${field.key}`
    : `fp__${field.key}`;
}

function resolveFieldLabel(field: DriverSchemaField): string {
  switch (field.key) {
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

function resolveFieldTestId(field: DriverSchemaField): string {
  if (field.key === 'disableSpoofing') return 'fp-spoof';
  if (field.storage === 'custom_param') return `fp-custom-${field.key}`;
  return `fp-${field.key}`;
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
  const hint = field.deprecated || field.description || undefined;

  if (field.widget === 'readonly') {
    return {
      colSpan: 1,
      component: 'BadgeValue',
      componentProps: { variant: 'secondary' },
      description: field.cliFlag ?? undefined,
      formatValue: (_record, ctx) => {
        const current = ctx.form[formName];
        return current
          ? `${current} GB`
          : hint || $t('browsers.field_ram_auto_hint');
      },
      id,
      label: resolveFieldLabel(field),
      name: formName,
      readOnly: true,
      testId,
      visibleWhen: extra?.visibleWhen,
    };
  }

  let component: SchemaFieldDef['component'] = 'Input';
  let componentProps: Record<string, any> = {};
  if (field.widget === 'select') {
    component = 'Select';
    componentProps = { options: field.options ?? [] };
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
    field.key === 'osVersion';

  return {
    colSpan: isFullWidth ? 2 : 1,
    component,
    componentProps,
    defaultValue: field.defaultValue ?? undefined,
    description: hint,
    id,
    label: resolveFieldLabel(field),
    name: formName,
    placeholder: FIELD_PLACEHOLDERS[field.key],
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

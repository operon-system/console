import type { Ref } from 'vue';

import type {
  SchemaFieldContext,
  SchemaFieldDef,
  SchemaSelectOption,
} from '@operon/common-ui';

import type { BrowserPresetItem } from '../../api/browsers';

import { computed, watch } from 'vue';

import { $t } from '../../locales';
import { useBrowserDriversStore } from '../../stores/browser-drivers';
import { useBrowsersStore } from '../../stores/browsers';
import { useProxiesStore } from '../../stores/proxies';
import { collectWorkspaceGroupAndTagStats } from './columns';
import { getLanguageOptions, getTimezoneOptions } from './driver-form-adapter';

export function filterPresetsByOs(
  presets: BrowserPresetItem[],
  osPlatform: unknown,
): BrowserPresetItem[] {
  const os = String(osPlatform || 'auto');
  if (os === 'auto') return presets;
  return presets.filter((p) => p.osPlatform === os);
}

export function findPresetById(
  presets: BrowserPresetItem[],
  presetId: unknown,
): BrowserPresetItem | null {
  const clean = String(presetId || '__none__');
  if (clean === '__none__') return null;
  return presets.find((p) => p.id === clean) ?? null;
}

export function useBrowserProfileResources(
  open: Ref<boolean>,
  overridePresets?: () => BrowserPresetItem[] | undefined,
) {
  const browsersStore = useBrowsersStore();
  const driversStore = useBrowserDriversStore();
  const proxiesStore = useProxiesStore();

  const allPresets = computed(() => {
    const provided = overridePresets?.();
    return provided && provided.length > 0 ? provided : browsersStore.presets;
  });

  watch(
    open,
    (isOpen) => {
      if (!isOpen) return;
      if (browsersStore.presets.length === 0) {
        void browsersStore.fetchPresets().catch(() => {});
      }
      if (proxiesStore.items.length === 0) {
        void proxiesStore.fetchProxies().catch(() => {});
      }
      if (driversStore.drivers.length === 0) {
        void driversStore.fetchDrivers().catch(() => {});
      }
    },
    { immediate: true },
  );

  function buildDriverVersionOptions(opts?: {
    currentVersion?: null | string;
    installedOnly?: boolean;
  }) {
    const activeVer = driversStore.activeDriverVersion;
    const base = [
      {
        label: $t('browsers.runtime_follow_active', {
          version: activeVer || 'auto',
        }),
        value: '__active__',
      },
    ];
    const seen = new Set<string>();
    const items: Array<{ label: string; value: string }> = [];
    const source = opts?.installedOnly
      ? driversStore.drivers.filter((d) => d.installed)
      : driversStore.drivers;

    for (const rel of source) {
      if (seen.has(rel.version)) continue;
      seen.add(rel.version);
      const suffix = rel.installed ? ` (${rel.channel})` : ` · ${rel.status}`;
      items.push({
        label: opts?.installedOnly
          ? `v${rel.version}`
          : `v${rel.version}${suffix}`,
        value: rel.version,
      });
    }
    const currentVer = opts?.currentVersion?.trim();
    if (currentVer && !seen.has(currentVer)) {
      items.unshift({ label: `v${currentVer}`, value: currentVer });
    }
    return [...base, ...items];
  }

  const taxonomyStats = computed(() =>
    collectWorkspaceGroupAndTagStats(browsersStore.items),
  );
  const groupOptions = computed(() => taxonomyStats.value.groupOptions);
  const tagSuggestions = computed(() => taxonomyStats.value.tagSuggestions);

  return {
    allPresets,
    browsersStore,
    buildDriverVersionOptions,
    driversStore,
    groupOptions,
    proxiesStore,
    tagSuggestions,
  };
}

export function getOsPlatformOptions(autoLabel: string) {
  return [
    { label: autoLabel, value: 'auto' },
    { label: 'Windows', value: 'windows' },
    { label: 'macOS', value: 'macos' },
    { label: 'Linux', value: 'linux' },
  ];
}

export function getWebRtcOptions() {
  return [
    {
      label: $t('browsers.webrtc_proxy_shielded'),
      value: 'proxy_shielded',
    },
    {
      label: $t('browsers.webrtc_disabled'),
      value: 'disabled',
    },
    {
      label: $t('browsers.webrtc_default'),
      value: 'default',
    },
  ];
}

export function createGroupAndTagsFields(opts: {
  groupId: string;
  groupOptions?: () => SchemaSelectOption[];
  groupTestId?: string;
  tagsId: string;
  tagsPlaceholder?: string;
  tagSuggestions?: () => SchemaSelectOption[];
  tagsTestId?: string;
}): SchemaFieldDef[] {
  return [
    {
      component: 'Combobox',
      componentProps: () => ({
        allowCreate: true,
        createPrefix: $t('browsers.field_group_create_prefix'),
        emptyText: $t('browsers.field_group_empty'),
        options: opts.groupOptions?.() ?? [
          { label: 'default', value: 'default' },
        ],
        searchPlaceholder: $t('browsers.field_group_search_ph'),
      }),
      defaultValue: 'default',
      id: opts.groupId,
      label: () => $t('browsers.field_group'),
      name: 'groupName',
      placeholder: 'default',
      testId: opts.groupTestId,
    },
    {
      component: 'TagsInput',
      componentProps: () => ({
        emptyText: $t('browsers.field_tags_empty'),
        searchPlaceholder: $t('browsers.field_tags_search_ph'),
        suggestions: opts.tagSuggestions?.() ?? [],
        valueType: 'csv',
      }),
      id: opts.tagsId,
      label: () => $t('browsers.field_tags'),
      name: 'tagsRaw',
      placeholder: opts.tagsPlaceholder ?? $t('browsers.field_tags_ph'),
      testId: opts.tagsTestId,
    },
  ];
}

export const STARTUP_URL_SUGGESTIONS: SchemaSelectOption[] = [
  { badge: 'google.com', label: 'Google', value: 'https://google.com' },
  { badge: 'facebook.com', label: 'Facebook', value: 'https://facebook.com' },
  { badge: 'youtube.com', label: 'YouTube', value: 'https://youtube.com' },
  { badge: 'tiktok.com', label: 'TikTok', value: 'https://tiktok.com' },
  { badge: 'x.com', label: 'X', value: 'https://x.com' },
  {
    badge: 'instagram.com',
    label: 'Instagram',
    value: 'https://instagram.com',
  },
  { badge: 'amazon.com', label: 'Amazon', value: 'https://amazon.com' },
  { badge: 'shopee.vn', label: 'Shopee', value: 'https://shopee.vn' },
  {
    badge: 'mail.google.com',
    label: 'Gmail',
    value: 'https://mail.google.com',
  },
  {
    badge: 'browserleaks.com',
    label: 'Check IP',
    value: 'https://browserleaks.com/ip',
  },
];

export function createStartupAndExtensionFields(opts: {
  extensionsId: string;
  extensionsTestId?: string;
  startupUrlsId: string;
  startupUrlsPlaceholder?: string;
  startupUrlsTestId?: string;
}): SchemaFieldDef[] {
  return [
    {
      colSpan: 2,
      component: 'TagsInput',
      componentProps: () => ({
        emptyText: $t('browsers.field_startup_urls_empty'),
        inlineSuggestions: true,
        lowercase: false,
        maxTags: 10,
        searchPlaceholder: $t('browsers.field_startup_urls_search_ph'),
        suggestions: STARTUP_URL_SUGGESTIONS,
        valueType: 'csv',
      }),
      help: () => $t('browsers.field_startup_urls_help'),
      id: opts.startupUrlsId,
      label: () => $t('browsers.detail_startup_urls'),
      name: 'startupUrlsRaw',
      placeholder: opts.startupUrlsPlaceholder ?? 'https://google.com',
      testId: opts.startupUrlsTestId,
    },
    {
      colSpan: 2,
      component: 'Input',
      help: () => $t('browsers.detail_extensions_hint'),
      id: opts.extensionsId,
      label: () => $t('browsers.detail_extensions'),
      name: 'extensionsRaw',
      placeholder: $t('browsers.detail_extensions_placeholder'),
      testId: opts.extensionsTestId,
    },
  ];
}

export function createTimezoneSchemaField(opts: {
  hasProxyFn: (form: Record<string, any>) => boolean;
  id: string;
  nullableSentinel?: string;
  placeholder?: string;
  testId: string;
}): SchemaFieldDef {
  return {
    component: 'Select',
    componentProps: () => ({
      allowCustom: true,
      ...(opts.nullableSentinel
        ? { nullableSentinel: opts.nullableSentinel }
        : {}),
      options: getTimezoneOptions(),
    }),
    defaultValue: opts.nullableSentinel ? undefined : '__auto__',
    disabledWhen: ({ form }: SchemaFieldContext) => !opts.hasProxyFn(form),
    help: ({ form }: SchemaFieldContext) =>
      opts.hasProxyFn(form) ? '' : $t('browsers.timezone_direct_disabled_help'),
    id: opts.id,
    label: () => $t('browsers.field_timezone'),
    name: 'timezone',
    placeholder: opts.placeholder ?? $t('browsers.timezone_auto'),
    testId: opts.testId,
  };
}

export function createLanguageSchemaField(opts: {
  colSpan?: 1 | 2;
  id: string;
  name?: string;
  testId: string;
}): SchemaFieldDef {
  return {
    colSpan: opts.colSpan ?? 2,
    component: 'Select',
    componentProps: () => ({
      allowCustom: true,
      options: getLanguageOptions(),
    }),
    defaultValue: '__auto__',
    help: () => $t('browsers.field_lang_help'),
    id: opts.id,
    label: () => $t('browsers.field_lang'),
    name: opts.name ?? 'lang',
    testId: opts.testId,
  };
}

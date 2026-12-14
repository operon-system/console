import type { SchemaFieldDef, SchemaSelectOption } from '@operon/common-ui';

import type {
  BatchTagsMode,
  BrowserProfileRecord,
  FingerprintConfig,
  PatchBrowserPatch,
} from '../../api/browsers';
import type { PoolProxyRecord } from '../../api/proxies';

import { $t } from '../../locales';
import { parseCommaList, parseStartupFlags } from './browser-profile-payload';
import {
  getAcceptLangOptions,
  getStaticLanguageOptions,
  getTimezoneOptions,
  resolveLanguagePreset,
  resolveProxyCountryPreset,
} from './driver-form-adapter';
import {
  getWebRtcOptions,
  STARTUP_URL_SUGGESTIONS,
} from './profile-schema-fields';

export const BULK_KEEP_SENTINEL = '__keep__';
export const BULK_CLEAR_SENTINEL = '__clear__';

export type BulkFieldTier = 'locale_network' | 'safe';

export interface BulkEditWarning {
  code: string;
  message: string;
  severity: 'destructive' | 'warning';
}

export interface BulkFieldBuildDeps {
  driverVersionOptions: SchemaSelectOption[];
  groupOptions?: SchemaSelectOption[];
  proxyOptions: SchemaSelectOption[];
  tagSuggestions?: SchemaSelectOption[];
  workspaceOptions?: SchemaSelectOption[];
}

export interface BulkFieldDescriptor {
  applyToPatch: (ctx: {
    draft: Record<string, any>;
    fpPatch: FingerprintConfig;
    patch: PatchBrowserPatch;
  }) => void;
  buildSchemaFields: (deps: BulkFieldBuildDeps) => SchemaFieldDef[];
  defaults: Record<string, any>;
  evaluateWarnings?: (ctx: {
    draft: Record<string, any>;
    proxiesById: Map<string, PoolProxyRecord>;
    targets: BrowserProfileRecord[];
  }) => BulkEditWarning[];
  formNames: readonly string[];
  hasChange: (draft: Record<string, any>) => boolean;
  key: string;
  requiresRestart?: boolean;
  tier: BulkFieldTier;
}

function keepOption(): SchemaSelectOption {
  return {
    label: $t('browsers.bulk_edit_keep_option'),
    value: BULK_KEEP_SENTINEL,
  };
}

function resolveEffectiveProxyId(
  target: BrowserProfileRecord,
  draft: Record<string, any>,
): string {
  const nextProxy = String(draft.proxyId ?? BULK_KEEP_SENTINEL);
  if (nextProxy === BULK_CLEAR_SENTINEL) return '';
  if (nextProxy !== BULK_KEEP_SENTINEL) return nextProxy;
  return target.proxyId?.trim() || '';
}

function targetHasEffectiveProxy(
  target: BrowserProfileRecord,
  draft: Record<string, any>,
): boolean {
  const nextProxy = String(draft.proxyId ?? BULK_KEEP_SENTINEL);
  if (nextProxy === BULK_CLEAR_SENTINEL) return false;
  if (nextProxy !== BULK_KEEP_SENTINEL) return true;
  return Boolean(target.proxyId?.trim() || target.proxy?.trim());
}

function countProxyLocaleMismatches(
  targets: BrowserProfileRecord[],
  proxiesById: Map<string, PoolProxyRecord>,
  opts: {
    draft: Record<string, any>;
    overrideLang?: string;
    overrideTz?: string;
  },
): number {
  let mismatched = 0;
  for (const target of targets) {
    const pid = resolveEffectiveProxyId(target, opts.draft);
    const pool = pid ? proxiesById.get(pid) : undefined;
    const expected = resolveProxyCountryPreset(pool?.countryCode);
    if (!expected) continue;

    const effectiveLang =
      opts.overrideLang || target.fingerprintConfig?.lang || '';
    const effectiveTz = opts.overrideTz || target.timezone || '';
    const langConflict =
      Boolean(effectiveLang) &&
      effectiveLang.toLowerCase() !== expected.lang.toLowerCase();
    const tzConflict =
      Boolean(effectiveTz) &&
      effectiveTz !== 'UTC' &&
      effectiveTz !== expected.timezone;
    if (langConflict || tzConflict) {
      mismatched += 1;
    }
  }
  return mismatched;
}

/**
 * Declarative, Open-Closed registry of fields supported in bulk editing.
 * Tier 0 (`safe`) fields do not touch hardware/navigator/network identity vectors.
 * Tier 1 (`locale_network`) fields attach real-time cross-check warnings.
 */
export const BULK_FIELD_REGISTRY: readonly BulkFieldDescriptor[] = [
  {
    applyToPatch: () => {},
    buildSchemaFields: (deps) => {
      const wsOpts = deps.workspaceOptions ?? [];
      if (wsOpts.length <= 1) return [];
      return [
        {
          component: 'Select',
          componentProps: () => ({
            options: [keepOption(), ...wsOpts],
          }),
          defaultValue: BULK_KEEP_SENTINEL,
          id: 'bulk-workspace',
          label: () => $t('browsers.field_workspace'),
          name: 'workspaceId',
          testId: 'bulk-field-workspace',
        },
      ];
    },
    defaults: { workspaceId: BULK_KEEP_SENTINEL },
    evaluateWarnings: ({ targets }) => {
      const runningCount = targets.filter((t) => t.isRunning).length;
      if (runningCount === 0) return [];
      return [
        {
          code: 'move_workspace_running_skip',
          message: $t('browsers.bulk_edit_move_running_warn', {
            running: runningCount,
            total: targets.length,
          }),
          severity: 'warning',
        },
      ];
    },
    formNames: ['workspaceId'],
    hasChange: (draft) => {
      const val = String(draft.workspaceId ?? BULK_KEEP_SENTINEL).trim();
      return Boolean(val) && val !== BULK_KEEP_SENTINEL;
    },
    key: 'workspaceId',
    requiresRestart: false,
    tier: 'safe',
  },
  {
    applyToPatch: ({ draft, patch }) => {
      const val = String(draft.groupName ?? '').trim();
      if (val) patch.groupName = val;
    },
    buildSchemaFields: (deps) => [
      {
        component: 'Combobox',
        componentProps: {
          allowCreate: true,
          clearable: true,
          createPrefix: $t('browsers.field_group_create_prefix'),
          emptyText: $t('browsers.field_group_empty'),
          options: deps.groupOptions ?? [],
          searchPlaceholder: $t('browsers.field_group_search_ph'),
        },
        id: 'bulk-group',
        label: () => $t('browsers.field_group'),
        name: 'groupName',
        placeholder: $t('browsers.bulk_edit_keep_ph'),
        testId: 'bulk-field-group',
      },
    ],
    defaults: { groupName: '' },
    formNames: ['groupName'],
    hasChange: (draft) => Boolean(String(draft.groupName ?? '').trim()),
    key: 'groupName',
    requiresRestart: false,
    tier: 'safe',
  },
  {
    applyToPatch: ({ draft, patch }) => {
      const parsed = parseCommaList(draft.tagsRaw);
      if (parsed.length > 0 || draft.tagsMode === 'replace') {
        patch.tags = parsed;
      }
    },
    buildSchemaFields: (deps) => [
      {
        component: 'TagsInput',
        componentProps: {
          emptyText: $t('browsers.field_tags_empty'),
          searchPlaceholder: $t('browsers.field_tags_search_ph'),
          suggestions: deps.tagSuggestions ?? [],
          valueType: 'csv',
        },
        id: 'bulk-tags',
        label: () => $t('browsers.field_tags'),
        name: 'tagsRaw',
        placeholder: $t('browsers.bulk_edit_keep_ph'),
        testId: 'bulk-field-tags',
      },
      {
        component: 'Select',
        componentProps: () => ({
          options: [
            { label: $t('browsers.bulk_edit_tags_append'), value: 'append' },
            { label: $t('browsers.bulk_edit_tags_replace'), value: 'replace' },
            { label: $t('browsers.bulk_edit_tags_remove'), value: 'remove' },
          ],
        }),
        defaultValue: 'append',
        id: 'bulk-tags-mode',
        label: () => $t('browsers.bulk_edit_tags_mode'),
        name: 'tagsMode',
        testId: 'bulk-field-tags-mode',
      },
    ],
    defaults: { tagsMode: 'append', tagsRaw: '' },
    evaluateWarnings: ({ draft, targets }) => {
      if (
        draft.tagsMode === 'replace' &&
        parseCommaList(draft.tagsRaw).length === 0
      ) {
        return [
          {
            code: 'clear_all_tags',
            message: $t('browsers.bulk_edit_warn_clear_tags', {
              count: targets.length,
            }),
            severity: 'warning',
          },
        ];
      }
      return [];
    },
    formNames: ['tagsRaw', 'tagsMode'],
    hasChange: (draft) =>
      parseCommaList(draft.tagsRaw).length > 0 || draft.tagsMode === 'replace',
    key: 'tags',
    requiresRestart: false,
    tier: 'safe',
  },
  {
    applyToPatch: ({ draft, patch }) => {
      const mode = String(draft.startupUrlsMode ?? BULK_KEEP_SENTINEL);
      const urls = parseCommaList(draft.startupUrlsRaw);
      if (mode === BULK_CLEAR_SENTINEL) {
        patch.startupUrls = [];
        return;
      }
      if (mode === 'replace' || urls.length > 0) {
        patch.startupUrls = urls;
      }
    },
    buildSchemaFields: () => [
      {
        colSpan: 2,
        component: 'Select',
        componentProps: () => ({
          options: [
            keepOption(),
            {
              label: $t('browsers.bulk_edit_urls_replace'),
              value: 'replace',
            },
            {
              label: $t('browsers.bulk_edit_urls_clear'),
              value: BULK_CLEAR_SENTINEL,
            },
          ],
        }),
        defaultValue: BULK_KEEP_SENTINEL,
        id: 'bulk-startup-urls-mode',
        label: () => $t('browsers.bulk_edit_urls_mode'),
        name: 'startupUrlsMode',
        onValueChange: (val, { setFieldValue }) => {
          if (val === BULK_CLEAR_SENTINEL || val === BULK_KEEP_SENTINEL) {
            setFieldValue('startupUrlsRaw', '');
          }
        },
        testId: 'bulk-field-startup-urls-mode',
      },
      {
        colSpan: 2,
        component: 'TagsInput',
        componentProps: {
          emptyText: $t('browsers.field_startup_urls_empty'),
          inlineSuggestions: true,
          lowercase: false,
          maxTags: 10,
          searchPlaceholder: $t('browsers.field_startup_urls_search_ph'),
          suggestions: STARTUP_URL_SUGGESTIONS,
          valueType: 'csv',
        },
        help: () => $t('browsers.field_startup_urls_help'),
        id: 'bulk-startup-urls',
        label: () => $t('browsers.detail_startup_urls'),
        name: 'startupUrlsRaw',
        onValueChange: (val, { form, setFieldValue }) => {
          if (
            parseCommaList(val).length > 0 &&
            form.startupUrlsMode === BULK_KEEP_SENTINEL
          ) {
            setFieldValue('startupUrlsMode', 'replace');
          }
        },
        placeholder: $t('browsers.bulk_edit_urls_ph'),
        testId: 'bulk-field-startup-urls',
        visibleWhen: ({ form }) => form.startupUrlsMode !== BULK_CLEAR_SENTINEL,
      },
    ],
    defaults: { startupUrlsMode: BULK_KEEP_SENTINEL, startupUrlsRaw: '' },
    evaluateWarnings: ({ draft, targets }) => {
      const mode = String(draft.startupUrlsMode ?? BULK_KEEP_SENTINEL);
      const urls = parseCommaList(draft.startupUrlsRaw);
      if (
        mode === BULK_CLEAR_SENTINEL ||
        (mode === 'replace' && urls.length === 0)
      ) {
        return [
          {
            code: 'clear_all_startup_urls',
            message: $t('browsers.bulk_edit_warn_clear_urls', {
              count: targets.length,
            }),
            severity: 'warning',
          },
        ];
      }
      return [];
    },
    formNames: ['startupUrlsMode', 'startupUrlsRaw'],
    hasChange: (draft) => {
      const mode = String(draft.startupUrlsMode ?? BULK_KEEP_SENTINEL);
      return (
        mode === BULK_CLEAR_SENTINEL ||
        mode === 'replace' ||
        parseCommaList(draft.startupUrlsRaw).length > 0
      );
    },
    key: 'startupUrls',
    requiresRestart: true,
    tier: 'safe',
  },
  {
    applyToPatch: ({ draft, patch }) => {
      const exts = parseCommaList(draft.extensionsRaw);
      if (exts.length > 0) patch.extensions = exts;
    },
    buildSchemaFields: () => [
      {
        colSpan: 2,
        component: 'Input',
        help: () => $t('browsers.detail_extensions_hint'),
        id: 'bulk-extensions',
        label: () => $t('browsers.detail_extensions'),
        name: 'extensionsRaw',
        placeholder: $t('browsers.bulk_edit_keep_ph'),
        testId: 'bulk-field-extensions',
      },
    ],
    defaults: { extensionsRaw: '' },
    formNames: ['extensionsRaw'],
    hasChange: (draft) => parseCommaList(draft.extensionsRaw).length > 0,
    key: 'extensions',
    requiresRestart: true,
    tier: 'safe',
  },
  {
    applyToPatch: ({ draft, patch }) => {
      const val = String(draft.runtimeVersion ?? BULK_KEEP_SENTINEL);
      if (val !== BULK_KEEP_SENTINEL) {
        patch.runtimeVersion = val === '__active__' ? null : val;
      }
    },
    buildSchemaFields: ({ driverVersionOptions }) => [
      {
        component: 'Select',
        componentProps: () => ({
          options: [keepOption(), ...driverVersionOptions],
        }),
        defaultValue: BULK_KEEP_SENTINEL,
        help: () => $t('browsers.field_runtime_version_help'),
        id: 'bulk-runtime-version',
        label: () => $t('browsers.field_runtime_version'),
        name: 'runtimeVersion',
        testId: 'bulk-field-runtime-version',
      },
    ],
    defaults: { runtimeVersion: BULK_KEEP_SENTINEL },
    formNames: ['runtimeVersion'],
    hasChange: (draft) =>
      String(draft.runtimeVersion ?? BULK_KEEP_SENTINEL) !== BULK_KEEP_SENTINEL,
    key: 'runtimeVersion',
    requiresRestart: true,
    tier: 'safe',
  },
  {
    applyToPatch: ({ draft, patch }) => {
      const flags = parseStartupFlags(draft.startupFlagsRaw);
      if (flags.length > 0) patch.startupFlags = flags;
    },
    buildSchemaFields: () => [
      {
        component: 'Input',
        help: () => $t('browsers.field_startup_flags_help'),
        id: 'bulk-startup-flags',
        label: () => $t('browsers.detail_startup_flags'),
        name: 'startupFlagsRaw',
        placeholder: $t('browsers.bulk_edit_keep_ph'),
        testId: 'bulk-field-startup-flags',
      },
    ],
    defaults: { startupFlagsRaw: '' },
    evaluateWarnings: ({ draft }) =>
      parseStartupFlags(draft.startupFlagsRaw).length > 0
        ? [
            {
              code: 'startup_flags_caution',
              message: $t('browsers.warn_startup_flags'),
              severity: 'warning',
            },
          ]
        : [],
    formNames: ['startupFlagsRaw'],
    hasChange: (draft) => parseStartupFlags(draft.startupFlagsRaw).length > 0,
    key: 'startupFlags',
    requiresRestart: true,
    tier: 'safe',
  },
  {
    applyToPatch: ({ draft, patch }) => {
      const val = String(draft.proxyId ?? BULK_KEEP_SENTINEL);
      if (val === BULK_KEEP_SENTINEL) return;
      if (val === BULK_CLEAR_SENTINEL) {
        patch.proxy = null;
        patch.proxyId = null;
      } else {
        patch.proxy = null;
        patch.proxyId = val;
      }
    },
    buildSchemaFields: ({ proxyOptions }) => [
      {
        colSpan: 2,
        component: 'Select',
        componentProps: () => ({
          options: [
            keepOption(),
            {
              label: $t('browsers.bulk_edit_clear_proxy'),
              value: BULK_CLEAR_SENTINEL,
            },
            ...proxyOptions,
          ],
        }),
        defaultValue: BULK_KEEP_SENTINEL,
        id: 'bulk-proxy-id',
        label: () => $t('browsers.field_proxy_pool'),
        name: 'proxyId',
        testId: 'bulk-field-proxy',
      },
    ],
    defaults: { proxyId: BULK_KEEP_SENTINEL },
    evaluateWarnings: ({ draft, proxiesById, targets }) => {
      const val = String(draft.proxyId ?? BULK_KEEP_SENTINEL);
      if (val === BULK_KEEP_SENTINEL || val === BULK_CLEAR_SENTINEL) return [];
      const warnings: BulkEditWarning[] = [];
      if (targets.length > 1) {
        warnings.push({
          code: 'shared_static_proxy',
          message: $t('browsers.bulk_edit_warn_shared_proxy', {
            count: targets.length,
          }),
          severity: 'warning',
        });
      }
      const overrideLang =
        String(draft.fp__lang ?? BULK_KEEP_SENTINEL) === BULK_KEEP_SENTINEL
          ? undefined
          : String(draft.fp__lang);
      const overrideTz =
        String(draft.timezone ?? BULK_KEEP_SENTINEL) === BULK_KEEP_SENTINEL
          ? undefined
          : String(draft.timezone);
      const mismatches = countProxyLocaleMismatches(targets, proxiesById, {
        draft,
        overrideLang,
        overrideTz,
      });
      if (mismatches > 0) {
        warnings.push({
          code: 'proxy_locale_mismatch',
          message: $t('browsers.bulk_edit_warn_proxy_locale', {
            count: mismatches,
          }),
          severity: 'warning',
        });
      }
      return warnings;
    },
    formNames: ['proxyId'],
    hasChange: (draft) =>
      String(draft.proxyId ?? BULK_KEEP_SENTINEL) !== BULK_KEEP_SENTINEL,
    key: 'proxyId',
    requiresRestart: true,
    tier: 'locale_network',
  },
  {
    applyToPatch: ({ draft, fpPatch }) => {
      const rawLang = String(draft.fp__lang ?? BULK_KEEP_SENTINEL).trim();
      if (!rawLang || rawLang === BULK_KEEP_SENTINEL) return;
      fpPatch.lang = rawLang;
      const explicitAccept = String(
        draft.fp__acceptLang ?? BULK_KEEP_SENTINEL,
      ).trim();
      if (explicitAccept && explicitAccept !== BULK_KEEP_SENTINEL) {
        fpPatch.acceptLang = explicitAccept;
      } else {
        const preset = resolveLanguagePreset(rawLang);
        const primary = rawLang.split('-')[0] || 'en';
        fpPatch.acceptLang =
          preset?.acceptLang ?? `${rawLang},${primary};q=0.9`;
      }
    },
    buildSchemaFields: () => [
      {
        component: 'Select',
        componentProps: () => ({
          allowCustom: true,
          options: [keepOption(), ...getStaticLanguageOptions()],
        }),
        defaultValue: BULK_KEEP_SENTINEL,
        help: () => $t('browsers.field_lang_help'),
        id: 'bulk-lang',
        label: () => $t('browsers.field_lang'),
        name: 'fp__lang',
        onValueChange: (val, { setFieldValue }) => {
          const str = String(val || BULK_KEEP_SENTINEL);
          if (str === BULK_KEEP_SENTINEL) {
            setFieldValue('fp__acceptLang', BULK_KEEP_SENTINEL);
            return;
          }
          const preset = resolveLanguagePreset(str);
          const primary = str.split('-')[0] || 'en';
          setFieldValue(
            'fp__acceptLang',
            preset?.acceptLang ?? `${str},${primary};q=0.9`,
          );
        },
        testId: 'bulk-field-lang',
      },
      {
        component: 'Select',
        componentProps: () => ({
          allowCustom: true,
          options: [keepOption(), ...getAcceptLangOptions()],
        }),
        defaultValue: BULK_KEEP_SENTINEL,
        help: () => $t('browsers.field_accept_lang_help'),
        id: 'bulk-accept-lang',
        label: () => $t('browsers.field_accept_lang'),
        name: 'fp__acceptLang',
        testId: 'bulk-field-accept-lang',
      },
    ],
    defaults: {
      fp__acceptLang: BULK_KEEP_SENTINEL,
      fp__lang: BULK_KEEP_SENTINEL,
    },
    evaluateWarnings: ({ draft, proxiesById, targets }) => {
      const lang = String(draft.fp__lang ?? BULK_KEEP_SENTINEL).trim();
      if (!lang || lang === BULK_KEEP_SENTINEL) return [];
      const mismatches = countProxyLocaleMismatches(targets, proxiesById, {
        draft,
        overrideLang: lang,
      });
      return mismatches > 0
        ? [
            {
              code: 'proxy_locale_mismatch',
              message: $t('browsers.bulk_edit_warn_proxy_locale', {
                count: mismatches,
              }),
              severity: 'warning',
            },
          ]
        : [];
    },
    formNames: ['fp__lang', 'fp__acceptLang'],
    hasChange: (draft) => {
      const lang = String(draft.fp__lang ?? BULK_KEEP_SENTINEL).trim();
      const acceptLang = String(
        draft.fp__acceptLang ?? BULK_KEEP_SENTINEL,
      ).trim();
      return (
        (Boolean(lang) && lang !== BULK_KEEP_SENTINEL) ||
        (Boolean(acceptLang) && acceptLang !== BULK_KEEP_SENTINEL)
      );
    },
    key: 'lang',
    requiresRestart: true,
    tier: 'locale_network',
  },
  {
    applyToPatch: ({ draft, fpPatch }) => {
      const langChanged =
        String(draft.fp__lang ?? BULK_KEEP_SENTINEL) !== BULK_KEEP_SENTINEL;
      if (langChanged) return;
      const acceptLang = String(
        draft.fp__acceptLang ?? BULK_KEEP_SENTINEL,
      ).trim();
      if (acceptLang && acceptLang !== BULK_KEEP_SENTINEL) {
        fpPatch.acceptLang = acceptLang;
      }
    },
    buildSchemaFields: () => [],
    defaults: {},
    formNames: [],
    hasChange: (draft) =>
      String(draft.fp__acceptLang ?? BULK_KEEP_SENTINEL) !== BULK_KEEP_SENTINEL,
    key: 'acceptLangStandalone',
    requiresRestart: true,
    tier: 'locale_network',
  },
  {
    applyToPatch: ({ draft, patch }) => {
      const tz = String(draft.timezone ?? BULK_KEEP_SENTINEL).trim();
      if (!tz || tz === BULK_KEEP_SENTINEL) return;
      patch.timezone = tz === '__auto__' ? null : tz;
    },
    buildSchemaFields: () => [
      {
        component: 'Select',
        componentProps: () => ({
          allowCustom: true,
          options: [keepOption(), ...getTimezoneOptions()],
        }),
        defaultValue: BULK_KEEP_SENTINEL,
        id: 'bulk-timezone',
        label: () => $t('browsers.field_timezone'),
        name: 'timezone',
        testId: 'bulk-field-timezone',
      },
    ],
    defaults: { timezone: BULK_KEEP_SENTINEL },
    evaluateWarnings: ({ draft, proxiesById, targets }) => {
      const tz = String(draft.timezone ?? BULK_KEEP_SENTINEL).trim();
      if (!tz || tz === BULK_KEEP_SENTINEL || tz === '__auto__') return [];
      const warnings: BulkEditWarning[] = [];
      const directCount = targets.filter(
        (t) => !targetHasEffectiveProxy(t, draft),
      ).length;
      if (directCount > 0) {
        warnings.push({
          code: 'direct_custom_timezone',
          message: $t('browsers.bulk_edit_warn_direct_tz', {
            count: directCount,
          }),
          severity: 'warning',
        });
      }
      const mismatches = countProxyLocaleMismatches(targets, proxiesById, {
        draft,
        overrideTz: tz,
      });
      if (mismatches > 0) {
        warnings.push({
          code: 'proxy_locale_mismatch',
          message: $t('browsers.bulk_edit_warn_proxy_locale', {
            count: mismatches,
          }),
          severity: 'warning',
        });
      }
      return warnings;
    },
    formNames: ['timezone'],
    hasChange: (draft) => {
      const tz = String(draft.timezone ?? BULK_KEEP_SENTINEL).trim();
      return Boolean(tz) && tz !== BULK_KEEP_SENTINEL;
    },
    key: 'timezone',
    requiresRestart: true,
    tier: 'locale_network',
  },
  {
    applyToPatch: ({ draft, fpPatch }) => {
      const val = String(draft.fp__webrtcMode ?? BULK_KEEP_SENTINEL).trim();
      if (val && val !== BULK_KEEP_SENTINEL) {
        fpPatch.webrtcMode = val;
      }
    },
    buildSchemaFields: () => [
      {
        component: 'Select',
        componentProps: () => ({
          options: [keepOption(), ...getWebRtcOptions()],
        }),
        defaultValue: BULK_KEEP_SENTINEL,
        help: () => $t('browsers.field_webrtc_help'),
        id: 'bulk-webrtc',
        label: () => $t('browsers.field_webrtc'),
        name: 'fp__webrtcMode',
        testId: 'bulk-field-webrtc',
      },
    ],
    defaults: { fp__webrtcMode: BULK_KEEP_SENTINEL },
    evaluateWarnings: ({ draft, targets }) => {
      if (String(draft.fp__webrtcMode ?? '') !== 'default') return [];
      const hasAnyProxy = targets.some((t) =>
        targetHasEffectiveProxy(t, draft),
      );
      return hasAnyProxy
        ? [
            {
              code: 'webrtc_leak_risk',
              message: $t('browsers.warn_webrtc_leak'),
              severity: 'destructive',
            },
          ]
        : [];
    },
    formNames: ['fp__webrtcMode'],
    hasChange: (draft) => {
      const val = String(draft.fp__webrtcMode ?? BULK_KEEP_SENTINEL).trim();
      return Boolean(val) && val !== BULK_KEEP_SENTINEL;
    },
    key: 'webrtcMode',
    requiresRestart: true,
    tier: 'locale_network',
  },
];

export function createInitialBulkDraft(
  presetValues?: Record<string, any>,
): Record<string, any> {
  const base: Record<string, any> = {};
  for (const descriptor of BULK_FIELD_REGISTRY) {
    Object.assign(base, descriptor.defaults);
  }
  return presetValues ? { ...base, ...presetValues } : base;
}

export function hasBulkChanges(draft: Record<string, any>): boolean {
  return BULK_FIELD_REGISTRY.some((descriptor) => descriptor.hasChange(draft));
}

export function buildBulkPatchPayload(draft: Record<string, any>): {
  patch: PatchBrowserPatch;
  tagsMode: BatchTagsMode;
} {
  const patch: PatchBrowserPatch = {};
  const fpPatch: FingerprintConfig = {};
  for (const descriptor of BULK_FIELD_REGISTRY) {
    if (!descriptor.hasChange(draft)) continue;
    descriptor.applyToPatch({ draft, fpPatch, patch });
  }
  if (Object.keys(fpPatch).length > 0) {
    patch.fingerprintConfig = fpPatch;
  }
  const rawTagsMode = String(draft.tagsMode ?? 'append');
  const tagsMode: BatchTagsMode =
    rawTagsMode === 'replace' || rawTagsMode === 'remove'
      ? rawTagsMode
      : 'append';
  return { patch, tagsMode };
}

export function evaluateBulkEditWarnings(ctx: {
  draft: Record<string, any>;
  proxies: PoolProxyRecord[];
  targets: BrowserProfileRecord[];
}): BulkEditWarning[] {
  const proxiesById = new Map(ctx.proxies.map((p) => [p.id, p]));
  const deduped = new Map<string, BulkEditWarning>();
  let needsRestart = false;

  for (const descriptor of BULK_FIELD_REGISTRY) {
    if (!descriptor.hasChange(ctx.draft)) continue;
    if (descriptor.requiresRestart) {
      needsRestart = true;
    }
    const items =
      descriptor.evaluateWarnings?.({
        draft: ctx.draft,
        proxiesById,
        targets: ctx.targets,
      }) ?? [];
    for (const warning of items) {
      if (!deduped.has(warning.code)) {
        deduped.set(warning.code, warning);
      }
    }
  }

  const runningCount = ctx.targets.filter((t) => t.isRunning).length;
  if (needsRestart && runningCount > 0) {
    deduped.set('running_restart_required', {
      code: 'running_restart_required',
      message: $t('browsers.bulk_edit_warn_running', {
        running: runningCount,
        total: ctx.targets.length,
      }),
      severity: 'warning',
    });
  }

  return [...deduped.values()];
}

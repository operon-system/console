<script lang="ts" setup>
import type { SchemaFieldDef, SchemaSheetDefinition } from '@operon/common-ui';

import type {
  BrowserProfileRecord,
  FingerprintConfig,
  ProbeProxyResult,
} from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import {
  defineSchemaSheet,
  SchemaSheet,
  useAsyncAction,
} from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@operon-core/shadcn-ui';

import { AlertTriangle, Dices, Wifi } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowserDriversStore } from '../../stores/browser-drivers';
import { useBrowsersStore } from '../../stores/browsers';
import { useProxiesStore } from '../../stores/proxies';
import {
  FALLBACK_DRIVER_SCHEMA,
  getTimezoneOptions,
  getViewportPresetOptions,
  mapDriverFieldToSchemaDef,
  resolveViewportPresetValue,
  toDriverFieldFormName,
  VIEWPORT_PRESET_SPECS,
} from './driver-form-adapter';

defineOptions({ name: 'BrowserFormSheet' });

const props = defineProps<{
  target: BrowserProfileRecord | null;
}>();

const emit = defineEmits<{
  saved: [mode: 'create' | 'restart' | 'update', name: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useBrowsersStore();
const driversStore = useBrowserDriversStore();
const proxiesStore = useProxiesStore();

const baseFingerprint = ref<FingerprintConfig>({});
const selectedRuntimeVersion = ref('__active__');
const probeError = ref('');
const probeResult = ref<null | ProbeProxyResult>(null);
const { execute: executeProbe, isLoading: probing } = useAsyncAction();

const isEditMode = computed(() => Boolean(props.target));
const mode = computed<'create' | 'edit'>(() =>
  isEditMode.value ? 'edit' : 'create',
);

const activeDriverSchema = computed(() => {
  const targetVer =
    selectedRuntimeVersion.value === '__active__'
      ? null
      : selectedRuntimeVersion.value;
  return driversStore.resolveDriverSchema(targetVer) ?? FALLBACK_DRIVER_SCHEMA;
});

const driverVersionOptions = computed(() => {
  const activeVer = driversStore.activeDriverVersion;
  const followLabel = $t('browsers.runtime_follow_active', {
    version: activeVer || 'auto',
  });
  const base = [{ label: followLabel, value: '__active__' }];
  const seen = new Set<string>();
  const items: Array<{ label: string; value: string }> = [];

  for (const rel of driversStore.drivers) {
    if (seen.has(rel.version)) continue;
    seen.add(rel.version);
    const suffix = rel.installed ? ` (${rel.channel})` : ` · ${rel.status}`;
    items.push({
      label: `v${rel.version}${suffix}`,
      value: rel.version,
    });
  }
  const currentTargetVer = props.target?.runtimeVersion;
  if (currentTargetVer && !seen.has(currentTargetVer)) {
    items.unshift({ label: `v${currentTargetVer}`, value: currentTargetVer });
  }
  return [...base, ...items];
});

watch(
  [open, () => props.target],
  ([isOpen, target]) => {
    if (!isOpen) return;
    probeResult.value = null;
    probeError.value = '';
    selectedRuntimeVersion.value = target?.runtimeVersion || '__active__';
    void store.fetchPresets().catch(() => {});
    void proxiesStore.fetchProxies().catch(() => {});
    void driversStore.fetchDrivers().catch(() => {});
  },
  { immediate: true },
);

function parseTags(raw: unknown): string[] {
  return String(raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function hasConfiguredProxy(form: Record<string, any>): boolean {
  const proxyId = String(form.proxyId ?? '').trim();
  if (proxyId && proxyId !== '__custom__') return true;
  return Boolean(String(form.proxy ?? '').trim());
}

function handleCustomProxyInput(
  raw: number | string,
  currentProxy: string,
  setFieldValue: (fieldName: string, nextVal: unknown) => void,
) {
  const text = String(raw ?? '');
  if (text !== currentProxy) {
    setFieldValue('proxy', text);
  }
  if (text.trim()) {
    setFieldValue('proxyId', '__custom__');
  } else {
    setFieldValue('timezone', '');
  }
}

function handleProxyPoolChange(
  next: unknown,
  setFieldValue: (fieldName: string, nextVal: unknown) => void,
) {
  const clean = String(next || '__custom__');
  setFieldValue('proxyId', clean);
  if (clean === '__custom__') {
    setFieldValue('timezone', '');
  } else {
    setFieldValue('proxy', '');
    probeResult.value = null;
    probeError.value = '';
  }
}

async function handleProbeProxy(proxyValue: string) {
  const clean = proxyValue.trim();
  if (!clean) return;
  probeResult.value = null;
  probeError.value = '';
  const result = await executeProbe(() => store.probeProxy(clean), {
    errorFallback: $t('browsers.browser_action_failed'),
    showErrorToast: false,
    tracking: { action: 'probeProxy', view: 'BrowserFormSheet' },
  });
  if (result.ok) {
    probeResult.value = result.data;
  } else {
    probeError.value = result.error.message;
  }
}

function buildEditOrCustomFingerprint(
  values: Record<string, any>,
): FingerprintConfig {
  const base = isEditMode.value ? baseFingerprint.value : {};
  const activeFields = activeDriverSchema.value.fields;
  const activeKeySet = new Set(activeFields.map((f) => f.key));

  const customParams: Record<string, any> = {
    ...base.customParams,
  };
  for (const field of activeFields) {
    if (field.storage !== 'custom_param') continue;
    const raw = values[toDriverFieldFormName(field)];
    const cleanStr = typeof raw === 'string' ? raw.trim() : raw;
    if (cleanStr !== undefined && cleanStr !== null && cleanStr !== '') {
      customParams[field.key] = cleanStr;
    } else if (
      isEditMode.value &&
      base.customParams &&
      field.key in base.customParams
    ) {
      customParams[field.key] = null;
    }
  }

  const pickStr = (key: string, prev?: null | string) => {
    if (!activeKeySet.has(key)) return prev ?? undefined;
    const raw = values[`fp__${key}`];
    if (raw === null || raw === '__auto__') return undefined;
    const val = String(raw ?? '').trim();
    return val || prev || undefined;
  };
  const pickNum = (key: string, prev?: null | number) => {
    if (!activeKeySet.has(key)) return prev ?? undefined;
    const raw = values[`fp__${key}`];
    if (raw === '' || raw === undefined || raw === null) {
      return prev ?? undefined;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : (prev ?? undefined);
  };

  let nextSpoofing: string[] | undefined = base.disableSpoofing ?? undefined;
  if (activeKeySet.has('disableSpoofing')) {
    const arr = Array.isArray(values.fp__disableSpoofing)
      ? values.fp__disableSpoofing.map(String)
      : [];
    nextSpoofing = isEditMode.value || arr.length > 0 ? arr : undefined;
  }

  return {
    ...base,
    acceptLang: pickStr('acceptLang', base.acceptLang),
    brand: pickStr('brand', base.brand),
    customParams:
      Object.keys(customParams).length > 0 ? customParams : undefined,
    devicePixelRatio: pickNum('devicePixelRatio', base.devicePixelRatio),
    disableSpoofing: nextSpoofing,
    hardwareConcurrency: pickNum(
      'hardwareConcurrency',
      base.hardwareConcurrency,
    ),
    lang: pickStr('lang', base.lang),
    osPlatform: pickStr('osPlatform', base.osPlatform),
    osVersion: pickStr('osVersion', base.osVersion),
    screenHeight: pickNum('screenHeight', base.screenHeight),
    screenWidth: pickNum('screenWidth', base.screenWidth),
    seed: pickNum('seed', base.seed),
    webrtcMode: pickStr('webrtcMode', base.webrtcMode),
  };
}

const isManualOrEdit = ({
  form,
  mode: sheetMode,
}: {
  form: Record<string, any>;
  mode: string;
}) => sheetMode === 'edit' || form.fingerprintMode !== 'auto';

const profileSchema = computed<
  SchemaSheetDefinition<BrowserProfileRecord, Record<string, any>>
>(() => {
  const schemaData = activeDriverSchema.value;
  const primaryDriverFields: SchemaFieldDef[] = [];
  const customDriverFields: SchemaFieldDef[] = [];
  const advancedDriverFields: SchemaFieldDef[] = [];

  for (const field of schemaData.fields) {
    const def = mapDriverFieldToSchemaDef(field, {
      visibleWhen: isManualOrEdit,
    });
    if (field.storage === 'custom_param') {
      customDriverFields.push(def);
    } else if (
      field.group === 'advanced' ||
      field.key === 'screenWidth' ||
      field.key === 'screenHeight'
    ) {
      advancedDriverFields.push(def);
    } else {
      primaryDriverFields.push(def);
    }
  }

  return defineSchemaSheet<BrowserProfileRecord, Record<string, any>>({
    actions: [
      {
        closeOnSuccess: true,
        key: 'cancel',
        label: () => $t('common.cancel'),
        placement: 'footer-right',
        variant: 'outline',
      },
      {
        icon: Dices,
        key: 'randomize-seed',
        label: () => $t('browsers.randomize_seed'),
        onClick: ({ form }) => {
          form.fp__seed = Math.floor(100_000 + Math.random() * 9_000_000);
        },
        placement: 'section',
        sectionId: 'driver-advanced',
        variant: 'outline',
        visibleWhen: ({ form, mode: m }) =>
          m === 'edit' || form.fingerprintMode !== 'auto',
      },
      {
        key: 'save-restart',
        label: () => $t('browsers.save_restart_btn'),
        placement: 'footer-right',
        submit: true,
        variant: 'secondary',
        visibleWhen: ({ mode: m, record }) =>
          m === 'edit' && Boolean(record?.isRunning),
      },
      {
        key: 'submit',
        label: ({ mode: m }) =>
          m === 'edit' ? $t('common.save') : $t('browsers.form_create_title'),
        placement: 'footer-right',
        submit: true,
        variant: 'default',
      },
    ],
    key: 'browsers:profile-form',
    onSubmit: async (values, ctx) => {
      const trimmedName = String(values.name ?? '').trim();
      const tags = parseTags(values.tagsRaw);
      const isCustomProxy = !values.proxyId || values.proxyId === '__custom__';
      const cleanProxy = isCustomProxy ? String(values.proxy ?? '').trim() : '';
      const cleanProxyId = isCustomProxy ? '' : String(values.proxyId ?? '');
      const cleanPreset =
        values.selectedPresetId && values.selectedPresetId !== '__none__'
          ? String(values.selectedPresetId)
          : undefined;
      const cleanRuntime =
        values.runtimeVersion && values.runtimeVersion !== '__active__'
          ? String(values.runtimeVersion)
          : null;
      const startupUrls = parseTags(values.startupUrlsRaw);
      const cleanUa = String(values.userAgent ?? '').trim();
      const hasProxy = Boolean(cleanProxy || cleanProxyId);
      const cleanTz = hasProxy ? String(values.timezone ?? '').trim() : '';
      const cleanGroup = String(values.groupName ?? '').trim() || 'default';

      if (ctx.record) {
        const fp = buildEditOrCustomFingerprint(values);
        await store.patchProfile(ctx.record.id, {
          fingerprintConfig: fp,
          groupName: cleanGroup,
          name: trimmedName,
          preset: cleanPreset,
          proxy: cleanProxy || null,
          proxyId: cleanProxyId || null,
          runtimeVersion: cleanRuntime,
          startupUrls,
          tags,
          timezone: cleanTz || null,
          userAgent: cleanUa || null,
        });
        if (ctx.actionKey === 'save-restart' && ctx.record.isRunning) {
          await store.stopProfile(ctx.record.id, false);
          await store.launchProfile(ctx.record.id);
          emit('saved', 'restart', trimmedName);
        } else {
          emit('saved', 'update', trimmedName);
        }
        return;
      }

      const isAuto = values.fingerprintMode === 'auto';
      const fp: FingerprintConfig = isAuto
        ? {
            osPlatform:
              values.autoOsPlatform && values.autoOsPlatform !== 'auto'
                ? String(values.autoOsPlatform)
                : undefined,
            webrtcMode: String(values.autoWebrtcMode || 'proxy_shielded'),
          }
        : buildEditOrCustomFingerprint(values);

      await store.createProfile({
        fingerprintConfig: fp,
        groupName: cleanGroup,
        id: String(values.customId ?? '').trim() || undefined,
        name: trimmedName,
        preset: cleanPreset,
        proxy: cleanProxy || undefined,
        proxyId: cleanProxyId || undefined,
        randomize: true,
        runtimeVersion: cleanRuntime ?? undefined,
        startupUrls,
        tags,
        timezone: cleanTz || undefined,
        userAgent: cleanUa || undefined,
      });
      emit('saved', 'create', trimmedName);
    },
    sections: [
      {
        fields: [],
        id: 'running-warning',
        kind: 'slot',
        slotName: 'running-warning',
        visibleWhen: ({ mode: m, record }) =>
          m === 'edit' && Boolean(record?.isRunning),
      },
      {
        bordered: true,
        columns: 2,
        fields: [
          {
            component: 'Input',
            id: 'browser-name',
            label: () => $t('browsers.field_name'),
            name: 'name',
            placeholder: 'e.g. Shopee Checkout #1',
            required: true,
            rules: (val) =>
              String(val ?? '').trim().length > 0 ||
              $t('browsers.validation_name_required'),
          },
          {
            component: 'Select',
            componentProps: { options: driverVersionOptions.value },
            defaultValue: '__active__',
            help: () => $t('browsers.field_runtime_version_help'),
            id: 'browser-runtime-version',
            label: () => $t('browsers.field_runtime_version'),
            name: 'runtimeVersion',
            onValueChange: (val) => {
              selectedRuntimeVersion.value = String(val || '__active__');
            },
            testId: 'browser-runtime-version',
          },
        ],
        id: 'identity-core',
        kind: 'form',
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: false,
        fields: [
          {
            component: 'Input',
            disabledWhen: ({ mode: m }) => m === 'edit',
            help: () => $t('browsers.field_id_help'),
            id: 'browser-id',
            label: () => $t('browsers.field_id'),
            name: 'customId',
            placeholder: 'auto-generated',
          },
          {
            component: 'Input',
            defaultValue: 'default',
            id: 'browser-group',
            label: () => $t('browsers.field_group'),
            name: 'groupName',
            placeholder: 'default',
          },
          {
            colSpan: 2,
            component: 'Input',
            help: () => $t('browsers.field_tags_help'),
            id: 'browser-tags',
            label: () => $t('browsers.field_tags'),
            name: 'tagsRaw',
            placeholder: 'vip, sea, checkout',
          },
        ],
        id: 'identity-meta',
        kind: 'form',
        title: $t('browsers.section_identity_meta'),
      },
      {
        bordered: true,
        columns: 2,
        description: () => {
          const note = schemaData.notes;
          if (note) return note;
          return isEditMode.value ? '' : $t('browsers.auto_fingerprint_hint');
        },
        fields: [
          {
            colSpan: 2,
            component: 'ToggleGroup',
            componentProps: {
              options: [
                { label: $t('browsers.mode_auto'), value: 'auto' },
                { label: $t('browsers.mode_preset'), value: 'preset' },
                { label: $t('browsers.mode_custom'), value: 'custom' },
              ],
              testId: 'fp-mode',
            },
            defaultValue: 'auto',
            label: '',
            name: 'fingerprintMode',
            onValueChange: (val, { form, setFieldValue }) => {
              if (val !== 'preset' && form.selectedPresetId !== '__none__') {
                setFieldValue('selectedPresetId', '__none__');
              }
            },
            visibleWhen: ({ mode: m }) => m === 'create',
          },
          {
            colSpan: 2,
            component: 'Select',
            componentProps: () => ({
              options: [
                { label: $t('browsers.preset_custom'), value: '__none__' },
                ...store.presets.map((p) => ({ label: p.label, value: p.id })),
              ],
            }),
            defaultValue: '__none__',
            label: () => $t('browsers.field_preset'),
            name: 'selectedPresetId',
            onValueChange: (val, { setFieldValue }) => {
              const id = String(val || '__none__');
              if (id === '__none__') return;
              const matched = store.presets.find((p) => p.id === id);
              if (!matched) return;
              setFieldValue('fp__osPlatform', matched.osPlatform);
              setFieldValue('fp__osVersion', matched.osVersion);
              setFieldValue('fp__brand', matched.browserBrand);
              setFieldValue(
                'fp__hardwareConcurrency',
                String(matched.hardwareConcurrency),
              );
              setFieldValue('fp__screenWidth', matched.screenWidth);
              setFieldValue('fp__screenHeight', matched.screenHeight);
              setFieldValue(
                'viewportPreset',
                resolveViewportPresetValue(
                  matched.screenWidth,
                  matched.screenHeight,
                ),
              );
              setFieldValue(
                'fp__devicePixelRatio',
                String(matched.devicePixelRatio || 1),
              );
              setFieldValue('userAgent', matched.userAgent);
            },
            visibleWhen: ({ form, mode: m }) =>
              store.presets.length > 0 &&
              (m === 'edit' || form.fingerprintMode === 'preset'),
          },
          {
            component: 'Select',
            componentProps: {
              options: [
                { label: $t('browsers.detail_auto'), value: 'auto' },
                { label: 'Windows', value: 'windows' },
                { label: 'macOS', value: 'macos' },
                { label: 'Linux', value: 'linux' },
              ],
            },
            defaultValue: 'auto',
            label: () => $t('browsers.field_os'),
            name: 'autoOsPlatform',
            visibleWhen: ({ form, mode: m }) =>
              m === 'create' && form.fingerprintMode === 'auto',
          },
          {
            component: 'Select',
            componentProps: {
              options: [
                {
                  label: $t('browsers.webrtc_proxy_shielded'),
                  value: 'proxy_shielded',
                },
                { label: $t('browsers.webrtc_disabled'), value: 'disabled' },
                { label: $t('browsers.webrtc_default'), value: 'default' },
              ],
            },
            defaultValue: 'proxy_shielded',
            help: () => $t('browsers.field_webrtc_help'),
            label: () => $t('browsers.field_webrtc'),
            name: 'autoWebrtcMode',
            visibleWhen: ({ form, mode: m }) =>
              m === 'create' && form.fingerprintMode === 'auto',
          },
          ...primaryDriverFields,
          {
            component: 'Select',
            componentProps: () => ({
              options: getViewportPresetOptions(),
            }),
            defaultValue: '__auto__',
            id: 'browser-viewport-preset',
            label: () => $t('browsers.field_viewport_preset'),
            name: 'viewportPreset',
            onValueChange: (val, { form, setFieldValue }) => {
              const str = String(val || '__auto__');
              if (str === '__auto__') {
                setFieldValue('fp__screenWidth', '');
                setFieldValue('fp__screenHeight', '');
                return;
              }
              if (str === '__custom__') return;
              const matched = VIEWPORT_PRESET_SPECS.find(
                (p) => `${p.w}x${p.h}` === str,
              );
              if (matched) {
                setFieldValue('fp__screenWidth', matched.w);
                setFieldValue('fp__screenHeight', matched.h);
                if (matched.dpr && form.fp__osPlatform === 'macos') {
                  setFieldValue('fp__devicePixelRatio', matched.dpr);
                }
              }
            },
            testId: 'fp-viewport-preset',
            visibleWhen: isManualOrEdit,
          },
          {
            component: 'Select',
            componentProps: () => ({
              allowCustom: true,
              nullableSentinel: '__auto__',
              options: getTimezoneOptions(),
            }),
            description: ({ form }) =>
              hasConfiguredProxy(form)
                ? ''
                : $t('browsers.timezone_direct_disabled_help'),
            disabledWhen: ({ form }) => !hasConfiguredProxy(form),
            id: 'browser-tz',
            label: () => $t('browsers.field_timezone'),
            name: 'timezone',
            placeholder: $t('browsers.timezone_auto'),
            testId: 'fp-timezone',
            visibleWhen: isManualOrEdit,
          },
        ],
        id: 'fingerprint-main',
        kind: 'form',
      },
      {
        bordered: true,
        columns: 2,
        fields: customDriverFields,
        id: 'driver-custom',
        kind: 'form',
        title: $t('browsers.section_driver_legacy'),
        visibleWhen: (ctx) =>
          customDriverFields.length > 0 && isManualOrEdit(ctx),
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: false,
        fields: advancedDriverFields,
        id: 'driver-advanced',
        kind: 'form',
        title: $t('browsers.section_driver_advanced'),
        visibleWhen: (ctx) =>
          advancedDriverFields.length > 0 && isManualOrEdit(ctx),
      },
      {
        fields: [],
        id: 'proxy-controls',
        kind: 'slot',
        slotName: 'proxy-controls',
      },
      {
        bordered: true,
        collapsible: true,
        columns: 1,
        defaultOpen: false,
        fields: [
          {
            component: 'Input',
            help: () => $t('browsers.field_ua_help'),
            id: 'browser-ua',
            label: () => $t('browsers.field_ua'),
            name: 'userAgent',
            placeholder: 'Leave blank for automatic Chromium fingerprint UA',
          },
          {
            component: 'Input',
            help: () => $t('browsers.field_startup_urls_help'),
            id: 'browser-startup-urls',
            label: () => $t('browsers.field_startup_urls'),
            name: 'startupUrlsRaw',
            placeholder: 'https://example.com, https://iphey.com',
          },
        ],
        id: 'startup-advanced',
        kind: 'form',
        title: $t('browsers.section_startup_advanced'),
      },
    ],
    title: ({ mode: m }) =>
      m === 'edit'
        ? $t('browsers.form_edit_title')
        : $t('browsers.form_create_title'),
    toInitialValues: (target) => {
      if (!target) {
        baseFingerprint.value = {};
        return {
          autoOsPlatform: 'auto',
          autoWebrtcMode: 'proxy_shielded',
          customId: '',
          fingerprintMode: 'auto',
          fp__brand: 'Chrome',
          fp__devicePixelRatio: '1',
          fp__disableSpoofing: [],
          fp__hardwareConcurrency: '8',
          fp__osPlatform: 'windows',
          fp__webrtcMode: 'proxy_shielded',
          groupName: 'default',
          name: '',
          proxy: '',
          proxyId: '__custom__',
          runtimeVersion: '__active__',
          selectedPresetId: '__none__',
          startupUrlsRaw: '',
          tagsRaw: '',
          timezone: '',
          userAgent: '',
          viewportPreset: '__auto__',
        };
      }

      const fp = target.fingerprintConfig || {};
      baseFingerprint.value = {
        ...fp,
        customParams: fp.customParams ? { ...fp.customParams } : undefined,
        disableSpoofing: fp.disableSpoofing
          ? [...fp.disableSpoofing]
          : undefined,
      };
      const defaultDpr = fp.osPlatform === 'macos' ? '2' : '1';
      const customInit: Record<string, any> = {};
      for (const [k, v] of Object.entries(fp.customParams ?? {})) {
        customInit[`custom__${k}`] = v;
      }

      return {
        ...customInit,
        customId: target.id,
        fingerprintMode: 'custom',
        fp__acceptLang: fp.acceptLang || '',
        fp__brand: fp.brand || 'Chrome',
        fp__deviceMemoryGb: fp.deviceMemoryGb,
        fp__devicePixelRatio: fp.devicePixelRatio
          ? String(fp.devicePixelRatio)
          : defaultDpr,
        fp__disableSpoofing: [...(fp.disableSpoofing ?? [])],
        fp__hardwareConcurrency: String(fp.hardwareConcurrency || 8),
        fp__lang: fp.lang || '',
        fp__osPlatform: fp.osPlatform || 'windows',
        fp__osVersion: fp.osVersion || '',
        fp__screenHeight: fp.screenHeight ?? '',
        fp__screenWidth: fp.screenWidth ?? '',
        fp__seed: fp.seed ?? '',
        fp__webrtcMode: fp.webrtcMode || 'proxy_shielded',
        groupName: target.groupName || 'default',
        name: target.name,
        proxy: target.proxyId ? '' : target.proxy || '',
        proxyId: target.proxyId || '__custom__',
        runtimeVersion: target.runtimeVersion || '__active__',
        selectedPresetId: '__none__',
        startupUrlsRaw: (target.startupUrls || []).join(', '),
        tagsRaw: target.tags.join(', '),
        timezone: target.timezone || '',
        userAgent: target.userAgent || '',
        viewportPreset: resolveViewportPresetValue(
          fp.screenWidth,
          fp.screenHeight,
        ),
      };
    },
    widthClass: 'sm:max-w-[540px]',
  });
});
</script>

<template>
  <SchemaSheet
    v-model:open="open"
    :mode="mode"
    :record="target"
    :schema="profileSchema"
  >
    <template #running-warning>
      <Alert class="border-warning/40 bg-warning/10 text-warning">
        <AlertTriangle />
        <AlertDescription>
          {{ $t('browsers.form_running_warning') }}
        </AlertDescription>
      </Alert>
    </template>

    <template #proxy-controls="{ context, setFieldValue }">
      <FieldGroup class="border-border/70 gap-3 rounded-lg border p-3.5">
        <Field v-if="proxiesStore.items.length > 0" class="gap-1.5">
          <FieldLabel class="text-ui-label">
            {{ $t('browsers.field_proxy_pool') }}
          </FieldLabel>
          <Select
            :model-value="String(context.form.proxyId || '__custom__')"
            @update:model-value="
              (val) => handleProxyPoolChange(val, setFieldValue)
            "
          >
            <SelectTrigger class="text-ui-input h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="__custom__">
                  {{ $t('browsers.proxy_pool_custom') }}
                </SelectItem>
                <SelectItem
                  v-for="px in proxiesStore.items"
                  :key="px.id"
                  :value="px.id"
                >
                  {{ px.name || px.host }} ({{ px.displayUri }})
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <Field class="gap-1.5">
          <FieldLabel for="browser-proxy" class="text-ui-label">
            {{ $t('browsers.field_proxy') }}
          </FieldLabel>
          <div class="flex items-center gap-2">
            <Input
              id="browser-proxy"
              :model-value="String(context.form.proxy ?? '')"
              class="text-ui-input h-9 font-mono"
              placeholder="socks5://127.0.0.1:1080 or http://user:pass@host:8080"
              @update:model-value="
                (val) =>
                  handleCustomProxyInput(
                    val,
                    String(context.form.proxy ?? ''),
                    setFieldValue,
                  )
              "
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-9 shrink-0 gap-1.5"
              :disabled="probing || !String(context.form.proxy ?? '').trim()"
              @click="handleProbeProxy(String(context.form.proxy ?? ''))"
            >
              <Spinner v-if="probing" data-icon="inline-start" />
              <Wifi v-else data-icon="inline-start" />
              <span>{{ $t('browsers.test_proxy_btn') }}</span>
            </Button>
          </div>
          <div v-if="probeResult" class="pt-1">
            <Badge :variant="probeResult.alive ? 'success' : 'destructive'">
              {{
                probeResult.alive
                  ? $t('browsers.proxy_alive_msg', {
                      ip: probeResult.egressIp || probeResult.protocol,
                      rtt: probeResult.rttMs,
                    })
                  : $t('browsers.proxy_dead_msg', {
                      error: probeResult.error || 'failed',
                    })
              }}
            </Badge>
          </div>
          <p v-else-if="probeError" class="text-ui-caption text-destructive">
            {{ probeError }}
          </p>
        </Field>
      </FieldGroup>
    </template>
  </SchemaSheet>
</template>

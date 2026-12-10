<script lang="ts" setup>
import type { SchemaFieldDef, SchemaSheetDefinition } from '@operon/common-ui';

import type {
  BrowserProfileRecord,
  FingerprintConfig,
} from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import { defineSchemaSheet, SchemaSheet } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { Alert, AlertDescription, Button } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { AlertTriangle, X } from '@lucide/vue';

import { parseDriverFailureMessage } from '../../composables/use-browser-actions';
import { $t } from '../../locales';
import { useBrowserActivityStore } from '../../stores/browser-activity';
import BrowserProfileActivityTab from './browser-profile-activity-tab.vue';
import {
  buildCreateBrowserPayload,
  buildPatchBrowserPayload,
  buildProfileInitialValues,
  hasConfiguredProxy,
} from './browser-profile-payload';
import {
  FALLBACK_DRIVER_SCHEMA,
  getViewportPresetOptions,
  hasFingerprintHardwareMismatch,
  hasManualLocaleOrTimezone,
  mapDriverFieldToSchemaDef,
  resolveViewportPresetValue,
  sortFingerprintSchemaFields,
  VIEWPORT_PRESET_SPECS,
} from './driver-form-adapter';
import PresetSummaryCard from './preset-summary-card.vue';
import ProfileNetworkWarnings from './profile-network-warnings.vue';
import ProfileProxyField from './profile-proxy-field.vue';
import {
  createGroupAndTagsFields,
  createStartupAndExtensionFields,
  createTimezoneSchemaField,
  findPresetById,
  getOsPlatformOptions,
  useBrowserProfileResources,
} from './profile-schema-fields';
import ProfileSheetActions from './profile-sheet-actions.vue';

defineOptions({ name: 'BrowserFormSheet' });

const props = withDefaults(
  defineProps<{
    embedded?: boolean;
    initialSection?: 'activity' | 'fingerprint' | 'network' | 'overview';
    target: BrowserProfileRecord | null;
  }>(),
  {
    embedded: false,
    initialSection: 'overview',
  },
);

const emit = defineEmits<{
  cancel: [];
  cliCommand: [profile: BrowserProfileRecord];
  cookies: [profile: BrowserProfileRecord];
  delete: [profile: BrowserProfileRecord];
  saved: [
    mode: 'create' | 'restart' | 'update',
    name: string,
    profileId?: string,
  ];
}>();

const open = defineModel<boolean>('open', { default: false });

function handleSchemaOpenUpdate(nextOpen: boolean) {
  if (!props.embedded || nextOpen) {
    open.value = nextOpen;
  }
}

const {
  allPresets,
  browsersStore: store,
  buildDriverVersionOptions,
  driversStore,
  groupOptions,
  tagSuggestions,
} = useBrowserProfileResources(open);
const activityStore = useBrowserActivityStore();
const kernel = useKernel();

const workspaceOptions = computed(() =>
  (kernel.workspace.items ?? []).map((ws) => ({
    label: `${ws.name} (${ws.slug})`,
    value: ws.id,
  })),
);

const baseFingerprint = ref<FingerprintConfig>({});
const selectedRuntimeVersion = ref('__active__');
const activityOpen = ref(props.initialSection === 'activity');
const proxyResetKey = computed(() =>
  open.value ? `${props.target?.id ?? 'new'}:${props.initialSection}` : '',
);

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

const driverVersionOptions = computed(() =>
  buildDriverVersionOptions({
    currentVersion: props.target?.runtimeVersion,
    installedOnly: false,
  }),
);

watch(
  [
    open,
    () => props.target?.id,
    () => props.target?.runtimeVersion,
    () => props.target?.isRunning,
    () => props.target?.lastActivityAt,
    () => props.initialSection,
  ] as const,
  (next, prev) => {
    const [isOpen, profileId, runtimeVer] = next;
    const initialSec = next[5];
    if (!isOpen) return;
    const openedNow =
      !prev ||
      !prev[0] ||
      prev[1] !== profileId ||
      prev[5] !== initialSec;
    if (openedNow) {
      selectedRuntimeVersion.value = runtimeVer || '__active__';
      activityOpen.value = initialSec === 'activity';
    }
    if (profileId) {
      void activityStore.fetchBrowserActivity(profileId);
    }
  },
  { immediate: true },
);

function applyPresetToForm(
  presetId: string,
  setFieldValue: (fieldName: string, nextVal: unknown) => void,
) {
  const matched = findPresetById(allPresets.value, presetId);
  if (!matched) return;
  setFieldValue('fp__osPlatform', matched.osPlatform);
  setFieldValue('fp__osVersion', matched.osVersion);
  setFieldValue('fp__brand', matched.browserBrand);
  setFieldValue('fp__hardwareConcurrency', String(matched.hardwareConcurrency));
  setFieldValue('fp__screenWidth', matched.screenWidth);
  setFieldValue('fp__screenHeight', matched.screenHeight);
  setFieldValue(
    'viewportPreset',
    resolveViewportPresetValue(matched.screenWidth, matched.screenHeight),
  );
  setFieldValue(
    'fp__devicePixelRatio',
    String(matched.devicePixelRatio || 1),
  );
}

const isCustomOrEdit = ({
  form,
  mode: sheetMode,
}: {
  form: Record<string, any>;
  mode: string;
}) => sheetMode === 'edit' || form.fingerprintMode === 'custom';

const NETWORK_FIELD_KEYS = new Set(['acceptLang', 'lang', 'webrtcMode']);

const profileSchema = computed<
  SchemaSheetDefinition<BrowserProfileRecord, Record<string, any>>
>(() => {
  const schemaData = activeDriverSchema.value;
  let webrtcField: SchemaFieldDef | undefined;
  let langField: SchemaFieldDef | undefined;
  let acceptLangField: SchemaFieldDef | undefined;
  const fingerprintDriverFields: SchemaFieldDef[] = [];

  for (const field of schemaData.fields) {
    if (NETWORK_FIELD_KEYS.has(field.key)) {
      const mapped = mapDriverFieldToSchemaDef(field, {
        visibleWhen: field.key === 'acceptLang' ? isCustomOrEdit : undefined,
      });
      if (field.key === 'webrtcMode') webrtcField = mapped;
      else if (field.key === 'lang') langField = mapped;
      else if (field.key === 'acceptLang') acceptLangField = mapped;
      continue;
    }
    fingerprintDriverFields.push(
      mapDriverFieldToSchemaDef(field, {
        visibleWhen: isCustomOrEdit,
      }),
    );
  }

  const timezoneField = createTimezoneSchemaField({
    hasProxyFn: hasConfiguredProxy,
    id: 'browser-tz',
    nullableSentinel: '__auto__',
    testId: 'fp-timezone',
  });

  const orderedNetworkFields = [
    webrtcField,
    timezoneField,
    langField,
    acceptLangField,
  ].filter((f): f is SchemaFieldDef => Boolean(f));

  const viewportPresetField: SchemaFieldDef = {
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
      const matched = VIEWPORT_PRESET_SPECS.find((p) => `${p.w}x${p.h}` === str);
      if (matched) {
        setFieldValue('fp__screenWidth', matched.w);
        setFieldValue('fp__screenHeight', matched.h);
        if (matched.dpr && form.fp__osPlatform === 'macos') {
          setFieldValue('fp__devicePixelRatio', matched.dpr);
        }
      }
    },
    testId: 'fp-viewport-preset',
    visibleWhen: isCustomOrEdit,
  };

  const orderedFingerprintFields = sortFingerprintSchemaFields([
    ...fingerprintDriverFields,
    viewportPresetField,
  ]);

  return defineSchemaSheet<BrowserProfileRecord, Record<string, any>>({
    accordion: false,
    actions: [
      {
        closeOnSuccess: !props.embedded,
        key: 'cancel',
        label: () => $t('common.cancel'),
        onClick: () => {
          emit('cancel');
        },
        placement: 'footer-right',
        variant: 'outline',
      },
      {
        closeOnSuccess: !props.embedded,
        key: 'save-restart',
        label: () => $t('browsers.save_restart_btn'),
        placement: 'footer-right',
        submit: true,
        variant: 'secondary',
        visibleWhen: ({ mode: m, record }) =>
          m === 'edit' && Boolean(record?.isRunning),
      },
      {
        closeOnSuccess: !props.embedded,
        key: 'submit',
        label: ({ mode: m }) =>
          m === 'edit' ? $t('common.save') : $t('browsers.form_create_title'),
        placement: 'footer-right',
        submit: true,
        variant: 'default',
      },
    ],
    badges: ({ mode: m, record }) => {
      if (m !== 'edit' || !record) return [];
      const list: Array<{
        class?: string;
        label: string;
        variant: 'outline' | 'secondary';
      }> = [];
      if (record.isRunning) {
        list.push({
          class: 'border-success/30 bg-success/15 text-success',
          label: $t('browsers.running_badge'),
          variant: 'outline',
        });
      }
      if (record.isDefault) {
        list.push({
          label: $t('browsers.default_badge'),
          variant: 'secondary',
        });
      }
      return list;
    },
    copyableId: ({ mode: m, record }) =>
      m === 'edit' && record ? record.id : undefined,
    copyableIdTitle: () => $t('browsers.detail_copy_id'),
    key: 'browsers:profile-form',
    onSubmit: async (values, ctx) => {
      if (ctx.record) {
        const { name: trimmedName, payload } = buildPatchBrowserPayload(
          values,
          baseFingerprint.value,
          activeDriverSchema.value.fields,
        );
        await store.patchProfile(ctx.record.id, payload);
        const nextWorkspaceId = String(values.workspaceId ?? '').trim();
        if (
          !ctx.record.isRunning &&
          nextWorkspaceId &&
          nextWorkspaceId !== ctx.record.workspaceId
        ) {
          await store.moveProfileToWorkspace(ctx.record.id, nextWorkspaceId);
        }
        if (ctx.actionKey === 'save-restart' && ctx.record.isRunning) {
          await store.stopProfile(ctx.record.id, false);
          try {
            await store.launchProfile(ctx.record.id);
          } catch (error) {
            const raw = error instanceof Error ? error.message : String(error);
            const parsed = parseDriverFailureMessage(raw);
            throw new Error(parsed.message || raw, { cause: error });
          }
          emit('saved', 'restart', trimmedName, ctx.record.id);
        } else {
          emit('saved', 'update', trimmedName, ctx.record.id);
        }
        return;
      }

      const { name: trimmedName, payload } = buildCreateBrowserPayload(
        values,
        activeDriverSchema.value.fields,
      );
      const created = await store.createProfile(payload);
      emit(
        'saved',
        'create',
        created?.browser?.name || trimmedName || created?.id || 'Profile',
        created?.id ?? created?.browser?.id,
      );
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
        collapsible: true,
        columns: 2,
        defaultOpen: props.initialSection === 'overview',
        fields: [
          {
            component: 'Input',
            id: 'browser-name',
            label: () => $t('browsers.field_name'),
            name: 'name',
            placeholder: $t('browsers.field_name_ph'),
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
          ...createGroupAndTagsFields({
            groupId: 'browser-group',
            groupOptions: () => groupOptions.value,
            tagsId: 'browser-tags',
            tagSuggestions: () => tagSuggestions.value,
          }),
          {
            component: 'Select',
            componentProps: () => ({ options: workspaceOptions.value }),
            disabledWhen: ({ record }) => Boolean(record?.isRunning),
            help: ({ record }) =>
              record?.isRunning ? $t('browsers.workspace_running_hint') : '',
            id: 'browser-workspace',
            label: () => $t('browsers.field_workspace'),
            name: 'workspaceId',
            testId: 'browser-workspace-select',
            visibleWhen: ({ mode: m }) =>
              m === 'edit' && workspaceOptions.value.length > 1,
          },
          ...createStartupAndExtensionFields({
            extensionsId: 'browser-extensions',
            startupUrlsId: 'browser-startup-urls',
          }),
          {
            colSpan: 2,
            component: 'Input',
            help: () => $t('browsers.field_startup_flags_help'),
            id: 'browser-startup-flags',
            label: () => $t('browsers.detail_startup_flags'),
            name: 'startupFlagsRaw',
            placeholder: '--mute-audio --disable-notifications',
            visibleWhen: isCustomOrEdit,
          },
        ],
        id: 'sec-overview',
        kind: 'form',
        slotName: 'overview-flags',
        title: $t('browsers.section_profile_overview'),
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: props.initialSection === 'network',
        fields: orderedNetworkFields,
        id: 'sec-network',
        kind: 'form',
        slotName: 'network-proxy',
        title: $t('browsers.section_network_locale'),
      },
      {
        bordered: true,
        collapsible: true,
        columns: 2,
        defaultOpen: props.initialSection === 'fingerprint',
        description: schemaData.notes || undefined,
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
              if (val === 'preset') {
                if (
                  form.selectedPresetId === '__none__' &&
                  allPresets.value.length > 0
                ) {
                  const first = allPresets.value[0];
                  if (first) {
                    setFieldValue('selectedPresetId', first.id);
                    applyPresetToForm(first.id, setFieldValue);
                  }
                }
              } else if (form.selectedPresetId !== '__none__') {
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
                {
                  label: $t('browsers.preset_choose_placeholder'),
                  value: '__none__',
                },
                ...allPresets.value.map((p) => ({ label: p.label, value: p.id })),
              ],
            }),
            defaultValue: '__none__',
            label: () => $t('browsers.field_preset'),
            name: 'selectedPresetId',
            onValueChange: (val, { setFieldValue }) => {
              const id = String(val || '__none__');
              if (id !== '__none__') {
                applyPresetToForm(id, setFieldValue);
              }
            },
            testId: 'fp-preset-select',
            visibleWhen: ({ form, mode: m }) =>
              allPresets.value.length > 0 &&
              (m === 'edit' || form.fingerprintMode === 'preset'),
          },
          {
            component: 'Select',
            componentProps: {
              options: getOsPlatformOptions($t('browsers.detail_auto')),
            },
            defaultValue: 'auto',
            label: () => $t('browsers.field_os'),
            name: 'autoOsPlatform',
            visibleWhen: ({ form, mode: m }) =>
              m === 'create' && form.fingerprintMode === 'auto',
          },
          ...orderedFingerprintFields,
        ],
        id: 'sec-fingerprint',
        kind: 'form',
        slotName: 'fingerprint-alerts',
        title: $t('browsers.detail_fingerprint'),
      },
      {
        fields: [],
        id: 'sec-activity',
        kind: 'slot',
        slotName: 'profile-activity',
        visibleWhen: ({ mode: m, record }) =>
          m === 'edit' && Boolean(record?.id),
      },
    ],
    title: ({ mode: m, record }) =>
      m === 'edit' && record ? record.name : $t('browsers.form_create_title'),
    toInitialValues: (target) => {
      const init = buildProfileInitialValues(target);
      baseFingerprint.value = init.baseFp;
      return init.values;
    },
    widthClass: 'sm:max-w-[580px]',
  });
});
</script>

<template>
  <SchemaSheet
    :embedded="embedded"
    :mode="mode"
    :open="open"
    :record="target"
    :schema="profileSchema"
    @update:open="handleSchemaOpenUpdate"
  >
    <template #header-prefix="{ record }">
      <span
        v-if="record"
        data-testid="detail-status-dot"
        :class="
          cn(
            'size-2 shrink-0 rounded-full',
            record.isRunning ? 'bg-success' : 'bg-muted-foreground/45',
          )
        "
        :title="
          record.isRunning ? $t('browsers.running_badge') : $t('common.stopped')
        "
        :aria-label="
          record.isRunning ? $t('browsers.running_badge') : $t('common.stopped')
        "
      ></span>
    </template>

    <template #header-extra>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        class="text-muted-foreground hover:text-foreground size-7 shrink-0"
        :aria-label="$t('common.close')"
        :title="$t('common.close')"
        @click="handleSchemaOpenUpdate(false)"
      >
        <X />
      </Button>
    </template>

    <template #footer-left="{ record }">
      <ProfileSheetActions
        v-if="record"
        :profile="record"
        @cli-command="emit('cliCommand', $event)"
        @cookies="emit('cookies', $event)"
        @delete="emit('delete', $event)"
      />
    </template>

    <template #running-warning>
      <Alert class="border-warning/40 bg-warning/10 text-warning">
        <AlertTriangle />
        <AlertDescription>
          {{ $t('browsers.form_running_warning') }}
        </AlertDescription>
      </Alert>
    </template>

    <template #overview-flags-after="{ context }">
      <div
        v-if="String(context.form.startupFlagsRaw ?? '').trim()"
        class="col-span-full"
      >
        <Alert
          class="border-warning/40 bg-warning/10 text-warning"
          data-testid="warn-startup-flags"
        >
          <AlertTriangle />
          <AlertDescription>
            {{ $t('browsers.warn_startup_flags') }}
          </AlertDescription>
        </Alert>
      </div>
    </template>

    <template #network-proxy="{ context, setFieldValue }">
      <ProfileProxyField
        :form="context.form"
        :reset-key="proxyResetKey"
        :set-field-value="setFieldValue"
      />
    </template>

    <template #network-proxy-after="{ context }">
      <ProfileNetworkWarnings
        :has-proxy="hasConfiguredProxy(context.form)"
        :locale-mismatch="hasManualLocaleOrTimezone(context.form)"
        :webrtc-mode="context.form.fp__webrtcMode"
      />
    </template>

    <template #fingerprint-alerts-after="{ context, setFieldValue }">
      <div
        v-if="
          (context.mode === 'create' &&
            context.form.fingerprintMode === 'preset') ||
          String(context.form.userAgent ?? '').trim() ||
          (Array.isArray(context.form.fp__disableSpoofing) &&
            context.form.fp__disableSpoofing.length > 0) ||
          hasFingerprintHardwareMismatch(context.form)
        "
        class="col-span-full flex flex-col gap-2"
      >
        <template
          v-if="
            context.mode === 'create' &&
            context.form.fingerprintMode === 'preset'
          "
        >
          <Alert
            v-if="allPresets.length === 0"
            data-testid="preset-empty-alert"
          >
            <AlertTriangle />
            <AlertDescription>
              {{ $t('browsers.preset_empty_hint') }}
            </AlertDescription>
          </Alert>
          <PresetSummaryCard
            v-else
            :preset="findPresetById(allPresets, context.form.selectedPresetId)"
          />
        </template>
        <Alert
          v-if="String(context.form.userAgent ?? '').trim()"
          variant="destructive"
          data-testid="warn-legacy-ua"
        >
          <AlertTriangle />
          <AlertDescription class="flex items-center justify-between gap-2">
            <span>{{ $t('browsers.warn_legacy_ua') }}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              class="h-7 shrink-0 px-2.5 text-xs"
              data-testid="reset-legacy-ua-btn"
              @click="setFieldValue('userAgent', '')"
            >
              {{ $t('browsers.warn_reset_ua_btn') }}
            </Button>
          </AlertDescription>
        </Alert>

        <Alert
          v-if="
            Array.isArray(context.form.fp__disableSpoofing) &&
            context.form.fp__disableSpoofing.length > 0
          "
          variant="destructive"
          data-testid="warn-disable-spoofing"
        >
          <AlertTriangle />
          <AlertDescription>
            {{ $t('browsers.warn_disable_spoofing') }}
          </AlertDescription>
        </Alert>

        <Alert
          v-if="hasFingerprintHardwareMismatch(context.form)"
          class="border-warning/40 bg-warning/10 text-warning"
          data-testid="warn-hw-mismatch"
        >
          <AlertTriangle />
          <AlertDescription>
            {{ $t('browsers.warn_hw_mismatch') }}
          </AlertDescription>
        </Alert>
      </div>
    </template>

    <template #profile-activity="{ record }">
      <BrowserProfileActivityTab
        v-if="record?.id"
        v-model:open="activityOpen"
        :profile-id="record.id"
      />
    </template>
  </SchemaSheet>
</template>

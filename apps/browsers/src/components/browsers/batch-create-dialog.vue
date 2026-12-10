<script lang="ts" setup>
import type { SchemaSheetDefinition } from '@operon/common-ui';

import type {
  BrowserPresetItem,
  BrowserProfileRecord,
} from '../../api/browsers';

import { computed } from 'vue';

import { defineSchemaSheet, SchemaSheet } from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { AlertTriangle, Info, X } from '@lucide/vue';

import { $t } from '../../locales';
import {
  BATCH_MAX_COUNT,
  BATCH_QUICK_COUNTS,
  buildBatchCreatePayload,
  buildBatchInitialValues,
  formatBatchNamePreview,
  hasBatchConfiguredProxy,
  parseProxyLines,
} from './batch-create-payload';
import PresetSummaryCard from './preset-summary-card.vue';
import ProfileNetworkWarnings from './profile-network-warnings.vue';
import {
  createGroupAndTagsFields,
  createLanguageSchemaField,
  createStartupAndExtensionFields,
  createTimezoneSchemaField,
  filterPresetsByOs,
  findPresetById,
  getOsPlatformOptions,
  getWebRtcOptions,
  useBrowserProfileResources,
} from './profile-schema-fields';

defineOptions({ name: 'BatchCreateDialog' });

const props = defineProps<{
  presets?: BrowserPresetItem[];
}>();

const emit = defineEmits<{
  saved: [created: BrowserProfileRecord[], launchAfterCreate: boolean];
}>();

const open = defineModel<boolean>('open', { default: false });

const {
  allPresets,
  browsersStore,
  buildDriverVersionOptions,
  groupOptions,
  proxiesStore,
  tagSuggestions,
} = useBrowserProfileResources(open, () => props.presets);

function resolveProxyRatioBanner(form: Record<string, any>): null | {
  className: string;
  text: string;
  warn: boolean;
} {
  if (form.proxyMode === 'pool' && proxiesStore.items.length === 0) {
    return {
      className: '',
      text: $t('browsers.batch_proxy_pool_empty_hint'),
      warn: false,
    };
  }
  if (form.proxyMode !== 'list') return null;
  const parsed = parseProxyLines(form.proxiesRaw);
  if (parsed.valid.length === 0) return null;

  const count = Math.max(
    1,
    Math.min(BATCH_MAX_COUNT, Math.trunc(Number(form.count) || 1)),
  );
  if (parsed.valid.length === count) {
    return {
      className: 'border-success/30 bg-success/10 text-success',
      text: $t('browsers.batch_proxy_ratio_equal', {
        proxies: parsed.valid.length,
      }),
      warn: false,
    };
  }
  if (parsed.valid.length > count) {
    return {
      className: 'border-success/30 bg-success/10 text-success',
      text: $t('browsers.batch_proxy_ratio_unique', {
        count,
        proxies: parsed.valid.length,
      }),
      warn: false,
    };
  }
  return {
    className: 'border-warning/40 bg-warning/10 text-warning',
    text: $t('browsers.batch_proxy_ratio_shared', {
      count,
      per: Math.ceil(count / parsed.valid.length),
      proxies: parsed.valid.length,
    }),
    warn: true,
  };
}

const batchSchema = computed<SchemaSheetDefinition<null, Record<string, any>>>(
  () => {
    const driverOptions = buildDriverVersionOptions({ installedOnly: true });

    return defineSchemaSheet<null, Record<string, any>>({
      accordion: false,
      actions: [
        {
          closeOnSuccess: true,
          key: 'cancel',
          label: () => $t('common.cancel'),
          placement: 'footer-right',
          variant: 'outline',
        },
        {
          closeOnSuccess: true,
          key: 'submit',
          label: ({ form }) => {
            const safeCount = Math.max(
              0,
              Math.min(BATCH_MAX_COUNT, Math.trunc(Number(form.count) || 0)),
            );
            return $t('browsers.batch_submit', { count: safeCount });
          },
          placement: 'footer-right',
          submit: true,
          testId: 'browsers-batch-submit',
          variant: 'default',
        },
      ],
      description: () => $t('browsers.batch_dialog_desc'),
      key: 'browsers:batch-create',
      onSubmit: async (values) => {
        const { input, launchAfterCreate } = buildBatchCreatePayload(values);
        const res = await browsersStore.createProfilesBatch({
          ...input,
          namePrefix: input.namePrefix || $t('browsers.batch_name_prefix'),
        });
        if (res.created.length === 0 && res.failed > 0) {
          throw new Error(res.error || $t('browsers.batch_failed'));
        }
        emit('saved', res.created, launchAfterCreate);
      },
      sections: [
        {
          bordered: true,
          collapsible: true,
          columns: 2,
          defaultOpen: true,
          fields: [
            {
              component: 'Input',
              componentProps: {
                inputmode: 'numeric',
                max: BATCH_MAX_COUNT,
                min: 1,
                type: 'number',
              },
              help: () =>
                $t('browsers.batch_count_hint', { max: BATCH_MAX_COUNT }),
              id: 'batch-count',
              label: () => $t('browsers.batch_count_label'),
              name: 'count',
              rules: (val) => {
                const parsed = Number(val);
                if (!Number.isFinite(parsed) || parsed < 1) {
                  return $t('browsers.batch_count_min');
                }
                if (parsed > BATCH_MAX_COUNT) {
                  return $t('browsers.batch_count_max', {
                    max: BATCH_MAX_COUNT,
                  });
                }
                return true;
              },
              testId: 'batch-count',
            },
            {
              component: 'Input',
              help: ({ form }) =>
                $t('browsers.batch_name_preview', {
                  preview: formatBatchNamePreview(
                    form.namePrefix,
                    $t('browsers.batch_name_prefix'),
                    form.count,
                  ),
                }),
              id: 'batch-prefix',
              label: () => $t('browsers.batch_prefix_label'),
              name: 'namePrefix',
              placeholder: $t('browsers.batch_prefix_ph'),
              testId: 'batch-prefix',
            },
            ...createGroupAndTagsFields({
              groupId: 'batch-group',
              groupOptions: () => groupOptions.value,
              groupTestId: 'batch-group',
              tagsId: 'batch-tags',
              tagsPlaceholder: $t('browsers.batch_tags_ph'),
              tagSuggestions: () => tagSuggestions.value,
              tagsTestId: 'batch-tags',
            }),
            ...createStartupAndExtensionFields({
              extensionsId: 'batch-extensions',
              extensionsTestId: 'batch-extensions',
              startupUrlsId: 'batch-startup-urls',
              startupUrlsPlaceholder: $t('browsers.batch_startup_urls_ph'),
              startupUrlsTestId: 'batch-startup-urls',
            }),
            {
              colSpan: 2,
              component: 'Switch',
              defaultValue: false,
              help: () => $t('browsers.batch_launch_after_create_help'),
              id: 'batch-launch-after',
              label: () => $t('browsers.batch_launch_after_create'),
              name: 'launchAfterCreate',
              testId: 'batch-launch-after',
            },
          ],
          id: 'sec-batch-scope',
          kind: 'form',
          slotName: 'batch-scope',
          title: $t('browsers.batch_section_scope'),
        },
        {
          bordered: true,
          collapsible: true,
          columns: 2,
          defaultOpen: true,
          fields: [
            {
              colSpan: 2,
              component: 'ToggleGroup',
              componentProps: {
                options: getOsPlatformOptions(
                  $t('browsers.batch_os_short_auto'),
                ),
                testId: 'batch-os',
              },
              defaultValue: 'auto',
              help: () => $t('browsers.batch_os_hint'),
              label: () => $t('browsers.batch_os_label'),
              name: 'osPlatform',
              onValueChange: (nextOs, { form, setFieldValue }) => {
                const matched = filterPresetsByOs(allPresets.value, nextOs);
                if (
                  form.presetId !== '__none__' &&
                  !matched.some((p) => p.id === form.presetId)
                ) {
                  setFieldValue('presetId', '__none__');
                }
              },
            },
            {
              component: 'Select',
              componentProps: ({ form }) => ({
                options: [
                  {
                    label: $t('browsers.batch_preset_auto'),
                    value: '__none__',
                  },
                  ...filterPresetsByOs(allPresets.value, form.osPlatform).map(
                    (p) => ({
                      label: p.label,
                      value: p.id,
                    }),
                  ),
                ],
              }),
              defaultValue: '__none__',
              id: 'batch-preset',
              label: () => $t('browsers.batch_preset_label'),
              name: 'presetId',
              testId: 'batch-preset',
              visibleWhen: () => allPresets.value.length > 0,
            },
            {
              component: 'Select',
              componentProps: { options: driverOptions },
              defaultValue: '__active__',
              id: 'batch-driver',
              label: () => $t('browsers.batch_driver_label'),
              name: 'runtimeVersion',
              testId: 'batch-driver',
            },
          ],
          id: 'sec-batch-device',
          kind: 'form',
          slotName: 'batch-device',
          title: $t('browsers.batch_section_device'),
        },
        {
          bordered: true,
          collapsible: true,
          columns: 2,
          defaultOpen: true,
          fields: [
            {
              colSpan: 2,
              component: 'ToggleGroup',
              componentProps: {
                options: [
                  {
                    label: $t('browsers.batch_proxy_direct_short'),
                    value: 'direct',
                  },
                  {
                    label: $t('browsers.batch_proxy_pool_short'),
                    value: 'pool',
                  },
                  {
                    label: $t('browsers.batch_proxy_list_short'),
                    value: 'list',
                  },
                ],
                testId: 'batch-proxy-mode',
              },
              defaultValue: 'direct',
              label: () => $t('browsers.batch_proxy_mode_label'),
              name: 'proxyMode',
              onValueChange: (val, { setFieldValue }) => {
                if (val === 'direct') {
                  setFieldValue('timezone', '__auto__');
                }
              },
            },
            {
              colSpan: 2,
              component: 'Select',
              componentProps: {
                options: [
                  {
                    label: $t('browsers.batch_proxy_direct'),
                    value: '__none__',
                  },
                  ...proxiesStore.items.map((px) => ({
                    label: `${px.name || px.host} (${px.displayUri})`,
                    value: px.id,
                  })),
                ],
              },
              defaultValue: '__none__',
              id: 'batch-proxy-pool',
              label: () => $t('browsers.batch_proxy_pool_label'),
              name: 'proxyId',
              onValueChange: (val, { setFieldValue }) => {
                if (!val || val === '__none__') {
                  setFieldValue('timezone', '__auto__');
                }
              },
              rules: (val, { form }) => {
                if (form.proxyMode !== 'pool') return true;
                if (proxiesStore.items.length === 0) {
                  return $t('browsers.batch_proxy_pool_empty_hint');
                }
                if (!val || val === '__none__') {
                  return $t('browsers.batch_proxy_pool_label');
                }
                return true;
              },
              testId: 'batch-proxy-pool',
              visibleWhen: ({ form }) =>
                form.proxyMode === 'pool' && proxiesStore.items.length > 0,
            },
            {
              colSpan: 2,
              component: 'Textarea',
              componentProps: {
                class: 'font-mono text-xs',
                rows: 4,
              },
              help: () => $t('browsers.batch_proxy_list_hint'),
              id: 'batch-proxy-list',
              label: () => $t('browsers.batch_proxy_list_label'),
              name: 'proxiesRaw',
              placeholder:
                'socks5://user:pass@1.2.3.4:1080\nhttp://user:pass@5.6.7.8:8080',
              rules: (val, { form }) => {
                if (form.proxyMode !== 'list') return true;
                const parsed = parseProxyLines(val);
                const firstInvalid = parsed.invalid[0];
                if (firstInvalid) {
                  return $t('browsers.batch_proxy_list_invalid', {
                    count: parsed.invalid.length,
                    line: firstInvalid.line,
                  });
                }
                if (parsed.valid.length === 0) {
                  return $t('browsers.batch_proxy_list_empty');
                }
                return true;
              },
              testId: 'batch-proxy-list',
              visibleWhen: ({ form }) => form.proxyMode === 'list',
            },
            {
              component: 'Select',
              componentProps: { options: getWebRtcOptions() },
              defaultValue: 'proxy_shielded',
              help: () => $t('browsers.field_webrtc_help'),
              id: 'batch-webrtc',
              label: () => $t('browsers.field_webrtc'),
              name: 'webrtcMode',
              testId: 'batch-webrtc',
            },
            createTimezoneSchemaField({
              hasProxyFn: hasBatchConfiguredProxy,
              id: 'batch-timezone',
              testId: 'batch-timezone',
            }),
            createLanguageSchemaField({
              id: 'batch-lang',
              testId: 'batch-lang',
            }),
          ],
          id: 'sec-batch-network',
          kind: 'form',
          slotName: 'batch-network',
          title: $t('browsers.batch_section_network'),
        },
      ],
      title: () => $t('browsers.batch_dialog_title'),
      toInitialValues: () => buildBatchInitialValues(),
      widthClass: 'sm:max-w-[580px]',
    });
  },
);
</script>

<template>
  <SchemaSheet
    mode="create"
    :open="open"
    :record="null"
    :schema="batchSchema"
    @update:open="(val) => (open = val)"
  >
    <template #header-extra>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        class="text-muted-foreground hover:text-foreground size-7 shrink-0"
        :aria-label="$t('common.close')"
        :title="$t('common.close')"
        @click="open = false"
      >
        <X />
      </Button>
    </template>

    <template #batch-scope="{ context, setFieldValue }">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        class="flex w-full"
        :model-value="String(context.form.count ?? '')"
        data-testid="batch-count-quick"
        @update:model-value="
          (val) => {
            if (typeof val === 'string' && val) {
              setFieldValue('count', Number(val));
            }
          }
        "
      >
        <ToggleGroupItem
          v-for="presetCount in BATCH_QUICK_COUNTS"
          :key="presetCount"
          :value="String(presetCount)"
          :data-testid="`batch-count-quick-${presetCount}`"
          class="data-[state=on]:border-foreground/25 data-[state=on]:bg-accent flex-1 font-mono tabular-nums data-[state=on]:font-semibold"
        >
          {{ presetCount }}
        </ToggleGroupItem>
      </ToggleGroup>
    </template>

    <template #batch-device-after="{ context }">
      <PresetSummaryCard
        :preset="findPresetById(allPresets, context.form.presetId)"
        test-id="batch-preset-summary-card"
      />
    </template>

    <template #batch-network-after="{ context }">
      <div
        v-if="
          resolveProxyRatioBanner(context.form) ||
          (hasBatchConfiguredProxy(context.form) &&
            context.form.webrtcMode === 'default')
        "
        class="col-span-full flex flex-col gap-2"
      >
        <Alert
          v-if="resolveProxyRatioBanner(context.form)"
          :class="resolveProxyRatioBanner(context.form)?.className"
          data-testid="batch-proxy-ratio-alert"
        >
          <AlertTriangle v-if="resolveProxyRatioBanner(context.form)?.warn" />
          <Info v-else />
          <AlertDescription class="flex items-center justify-between gap-2">
            <span>{{ resolveProxyRatioBanner(context.form)?.text }}</span>
            <Badge
              v-if="context.form.proxyMode === 'list'"
              variant="secondary"
              class="shrink-0 font-mono text-[11px] tabular-nums"
            >
              {{ parseProxyLines(context.form.proxiesRaw).valid.length }}/{{
                Math.max(
                  1,
                  Math.min(
                    BATCH_MAX_COUNT,
                    Math.trunc(Number(context.form.count) || 1),
                  ),
                )
              }}
            </Badge>
          </AlertDescription>
        </Alert>

        <ProfileNetworkWarnings
          :has-proxy="hasBatchConfiguredProxy(context.form)"
          webrtc-leak-test-id="batch-warn-webrtc-leak"
          :webrtc-mode="context.form.webrtcMode"
        />
      </div>
    </template>
  </SchemaSheet>
</template>

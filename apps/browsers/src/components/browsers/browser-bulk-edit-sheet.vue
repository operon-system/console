<script lang="ts" setup>
import type {
  SchemaFieldDef,
  SchemaSectionDef,
  SchemaSheetDefinition,
} from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';

import { computed } from 'vue';

import { defineSchemaSheet, SchemaSheet } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { Alert, AlertDescription, Button } from '@operon-core/shadcn-ui';

import { AlertTriangle, X } from '@lucide/vue';

import { pushBrowserNotification } from '../../composables/batch-runner';
import { $t } from '../../locales';
import {
  buildBulkPatchPayload,
  BULK_FIELD_REGISTRY,
  BULK_KEEP_SENTINEL,
  createInitialBulkDraft,
  evaluateBulkEditWarnings,
  hasBulkChanges,
} from './bulk-edit-schema';
import { useBrowserProfileResources } from './profile-schema-fields';

defineOptions({ name: 'BrowserBulkEditSheet' });

const props = withDefaults(
  defineProps<{
    mode?: 'full' | 'language';
    presetValues?: Record<string, any>;
    targets: BrowserProfileRecord[];
    visibleFields?: readonly string[];
  }>(),
  {
    mode: 'full',
    presetValues: undefined,
    visibleFields: undefined,
  },
);

const emit = defineEmits<{
  applied: [updatedCount: number, skippedCount: number];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const {
  browsersStore,
  buildDriverVersionOptions,
  groupOptions,
  proxiesStore,
  tagSuggestions,
} = useBrowserProfileResources(open);

const driverVersionOptions = computed(() =>
  buildDriverVersionOptions({ installedOnly: false }),
);

const workspaceOptions = computed(() =>
  (kernel.workspace.items ?? []).map((ws) => ({
    label: `${ws.name} (${ws.slug})`,
    value: ws.id,
  })),
);

const proxyOptions = computed(() =>
  proxiesStore.items.map((p) => {
    const baseLabel = p.name?.trim() || p.displayUri;
    return {
      label: p.countryCode ? `${baseLabel} (${p.countryCode})` : baseLabel,
      value: p.id,
    };
  }),
);

const visibleFieldSet = computed(() =>
  props.visibleFields && props.visibleFields.length > 0
    ? new Set(props.visibleFields)
    : null,
);

function buildTierFields(tier: 'locale_network' | 'safe'): SchemaFieldDef[] {
  const deps = {
    driverVersionOptions: driverVersionOptions.value,
    groupOptions: groupOptions.value,
    proxyOptions: proxyOptions.value,
    tagSuggestions: tagSuggestions.value,
    workspaceOptions: workspaceOptions.value,
  };
  const fields: SchemaFieldDef[] = [];
  for (const descriptor of BULK_FIELD_REGISTRY) {
    if (descriptor.tier !== tier) continue;
    for (const field of descriptor.buildSchemaFields(deps)) {
      if (visibleFieldSet.value && !visibleFieldSet.value.has(field.name)) {
        continue;
      }
      fields.push(field);
    }
  }
  return fields;
}

const sheetSchema = computed<
  SchemaSheetDefinition<BrowserProfileRecord[], Record<string, any>>
>(() => {
  const safeFields = buildTierFields('safe');
  const localeFields = buildTierFields('locale_network');
  const sections: SchemaSectionDef[] = [];

  if (safeFields.length > 0) {
    sections.push({
      bordered: true,
      collapsible: true,
      columns: 2,
      defaultOpen: true,
      fields: safeFields,
      id: 'sec-bulk-safe',
      kind: 'form',
      title: $t('browsers.bulk_edit_section_safe'),
    });
  }

  if (localeFields.length > 0) {
    sections.push({
      bordered: true,
      collapsible: true,
      columns: 2,
      defaultOpen: true,
      fields: localeFields,
      id: 'sec-bulk-locale',
      kind: 'form',
      title: $t('browsers.bulk_edit_section_locale'),
    });
  }

  sections.push({
    fields: [],
    id: 'sec-bulk-warnings',
    kind: 'slot',
    slotName: 'bulk-warnings',
  });

  const isLanguageFocus = props.mode === 'language';
  return defineSchemaSheet<BrowserProfileRecord[], Record<string, any>>({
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
        disabledWhen: ({ form }) => !hasBulkChanges(form),
        key: 'submit',
        label: () =>
          $t('browsers.bulk_edit_apply_btn', { count: props.targets.length }),
        placement: 'footer-right',
        submit: true,
        testId: 'bulk-edit-submit',
        variant: 'default',
      },
    ],
    description: () =>
      isLanguageFocus
        ? $t('browsers.bulk_edit_language_desc')
        : $t('browsers.bulk_edit_desc'),
    key: `browsers:bulk-edit:${props.mode}`,
    onSubmit: async (values) => {
      if (props.targets.length === 0 || !hasBulkChanges(values)) return;
      const { patch, tagsMode } = buildBulkPatchPayload(values);
      const hasPatch = Object.keys(patch).length > 0;
      const nextWorkspaceId = String(
        values.workspaceId ?? BULK_KEEP_SENTINEL,
      ).trim();
      const hasWorkspaceMove = Boolean(
        nextWorkspaceId && nextWorkspaceId !== BULK_KEEP_SENTINEL,
      );
      if (!hasPatch && !hasWorkspaceMove) return;

      let updatedCount = 0;
      let skippedCount = 0;

      if (hasPatch) {
        const res = await browsersStore.batchPatchProfiles({
          ids: props.targets.map((t) => t.id),
          patch,
          tagsMode,
        });
        updatedCount = res.updated.length;
        skippedCount = res.skipped.length + res.errors.length;
      }

      if (hasWorkspaceMove) {
        const eligible = props.targets.filter(
          (t) => !t.isRunning && t.workspaceId !== nextWorkspaceId,
        );
        let moved = 0;
        let moveFailed = 0;
        for (const target of eligible) {
          try {
            await browsersStore.moveProfileToWorkspace(
              target.id,
              nextWorkspaceId,
            );
            moved += 1;
          } catch {
            moveFailed += 1;
          }
        }
        const runningSkipped = props.targets.filter((t) => t.isRunning).length;
        const wsSkipped = runningSkipped + moveFailed;
        if (hasPatch) {
          skippedCount = Math.max(skippedCount, wsSkipped);
        } else {
          updatedCount = moved;
          skippedCount = wsSkipped;
        }
      }

      const msg =
        skippedCount > 0
          ? $t('browsers.bulk_edit_partial', {
              skipped: skippedCount,
              updated: updatedCount,
            })
          : $t('browsers.bulk_edit_done', { updated: updatedCount });
      pushBrowserNotification(
        kernel,
        skippedCount > 0 ? 'warning' : 'success',
        msg,
      );
      emit('applied', updatedCount, skippedCount);
    },
    sections,
    testId: 'browser-bulk-edit-sheet',
    title: () =>
      isLanguageFocus
        ? $t('browsers.bulk_edit_language_title', {
            count: props.targets.length,
          })
        : $t('browsers.bulk_edit_title', { count: props.targets.length }),
    toInitialValues: () => createInitialBulkDraft(props.presetValues),
    widthClass: 'sm:max-w-[580px]',
  });
});
</script>

<template>
  <SchemaSheet
    v-model:open="open"
    mode="edit"
    :record="targets"
    :schema="sheetSchema"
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

    <template #bulk-warnings="{ context }">
      <div
        v-if="
          evaluateBulkEditWarnings({
            draft: context.form,
            proxies: proxiesStore.items,
            targets,
          }).length > 0
        "
        class="flex flex-col gap-2"
        data-testid="bulk-edit-warnings"
      >
        <Alert
          v-for="warn in evaluateBulkEditWarnings({
            draft: context.form,
            proxies: proxiesStore.items,
            targets,
          })"
          :key="warn.code"
          :variant="warn.severity === 'destructive' ? 'destructive' : 'default'"
          :class="
            warn.severity === 'warning'
              ? 'border-warning/40 bg-warning/10 text-warning'
              : undefined
          "
          :data-testid="`bulk-warn-${warn.code}`"
        >
          <AlertTriangle />
          <AlertDescription>{{ warn.message }}</AlertDescription>
        </Alert>
      </div>
    </template>
  </SchemaSheet>
</template>

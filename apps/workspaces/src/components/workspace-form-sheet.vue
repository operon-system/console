<script lang="ts" setup>
import type { WorkspaceRecord } from '../stores/workspaces';

import { computed, watch } from 'vue';

import {
  defineSchemaSheet,
  SchemaSheet,
  useAsyncAction,
} from '@operon/common-ui';

import { $t } from '../locales';
import { useWorkspacesStore } from '../stores/workspaces';

interface WorkspaceDraft {
  name: string;
  plan: string;
  slug: string;
  status: 'active' | 'archived' | 'suspended';
}

defineOptions({ name: 'WorkspaceFormSheet' });

const props = defineProps<{
  target: null | WorkspaceRecord;
}>();

const open = defineModel<boolean>('open', { default: false });

const workspacesStore = useWorkspacesStore();
const { execute } = useAsyncAction();

let slugEditedManually = false;

watch(
  [open, () => props.target],
  ([isOpen, target]) => {
    if (isOpen) {
      slugEditedManually = Boolean(target);
    }
  },
  { immediate: true },
);

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replaceAll(/[^\w\s-]/g, '')
    .replaceAll(/[\s_]+/g, '-')
    .replaceAll(/-+/g, '-')
    .replaceAll(/^-+|-+$/g, '');
}

const mode = computed<'create' | 'edit'>(() =>
  props.target ? 'edit' : 'create',
);

const schema = defineSchemaSheet<WorkspaceRecord, WorkspaceDraft>({
  actions: [
    {
      closeOnSuccess: true,
      key: 'cancel',
      label: () => $t('common.cancel'),
      placement: 'footer-right',
      variant: 'outline',
    },
    {
      disabledWhen: ({ form }) => String(form.name ?? '').trim().length < 2,
      key: 'submit',
      label: ({ mode: sheetMode }) =>
        sheetMode === 'edit'
          ? $t('common.save')
          : $t('workspaces.create_submit_btn'),
      placement: 'footer-right',
      submit: true,
      variant: 'default',
    },
  ],
  description: ({ mode: sheetMode }) =>
    sheetMode === 'edit'
      ? $t('workspaces.edit_modal_title')
      : $t('workspaces.create_modal_title'),
  key: 'workspaces:workspace-form',
  onSubmit: async (values, { record }) => {
    const trimmedName = String(values.name ?? '').trim();
    const normalizedSlug = toSlug(values.slug || trimmedName);
    const isEditing = Boolean(record);

    const result = await execute(
      async () => {
        if (record) {
          return await workspacesStore.updateWorkspace(record.id, {
            name: trimmedName,
            plan: values.plan || 'pro',
            slug: normalizedSlug,
            status: values.status || 'active',
          });
        }
        return await workspacesStore.createWorkspace({
          name: trimmedName,
          plan: values.plan || 'local',
          slug: normalizedSlug,
        });
      },
      {
        errorFallback: $t('workspaces.workspace_update_failed'),
        success: isEditing
          ? $t('workspaces.workspace_updated_success')
          : undefined,
        tracking: {
          action: isEditing ? 'updateWorkspace' : 'createWorkspace',
          view: 'WorkspaceFormSheet',
        },
      },
    );
    if (!result.ok) {
      throw new Error($t('workspaces.workspace_update_failed'));
    }
  },
  sections: [
    {
      columns: 1,
      fields: [
        {
          component: 'Input',
          defaultValue: '',
          label: () => $t('common.name'),
          name: 'name',
          onEnterSubmit: true,
          onValueChange: (val, { setFieldValue }) => {
            if (!slugEditedManually) {
              setFieldValue('slug', toSlug(String(val ?? '')));
            }
          },
          placeholder: $t('workspaces.name_placeholder'),
          required: true,
          rules: (val) =>
            String(val ?? '').trim().length >= 2 ||
            $t('workspaces.workspace_name_slug_required'),
        },
        {
          component: 'Input',
          defaultValue: '',
          description: () => $t('workspaces.slug_hint'),
          label: 'Slug',
          name: 'slug',
          onEnterSubmit: true,
          onValueChange: (val, { form, setFieldValue }) => {
            const clean = toSlug(String(val ?? ''));
            const auto = toSlug(String(form.name ?? ''));
            slugEditedManually = clean.length > 0 && clean !== auto;
            if (clean !== val) {
              setFieldValue('slug', clean);
            }
          },
          placeholder: $t('workspaces.slug_placeholder'),
          required: true,
          rules: (val) =>
            toSlug(String(val ?? '')).length >= 2 ||
            $t('workspaces.workspace_name_slug_required'),
        },
        {
          component: 'Select',
          componentProps: () => ({
            options: [
              { label: $t('common.active'), value: 'active' },
              { label: $t('workspaces.status_archived'), value: 'archived' },
              { label: $t('common.suspended'), value: 'suspended' },
            ],
          }),
          defaultValue: 'active',
          label: () => $t('common.status'),
          name: 'status',
          visibleWhen: ({ mode: sheetMode }) => sheetMode === 'edit',
        },
      ],
      id: 'workspace-form',
      kind: 'form',
    },
  ],
  title: ({ mode: sheetMode }) =>
    sheetMode === 'edit'
      ? $t('workspaces.edit_modal_title')
      : $t('workspaces.create_modal_title'),
  toInitialValues: (record) =>
    record
      ? {
          name: record.name,
          plan: record.plan || 'pro',
          slug: record.slug,
          status: record.status,
        }
      : {
          name: '',
          plan: 'local',
          slug: '',
          status: 'active',
        },
  widthClass: 'sm:max-w-[440px]',
});
</script>

<template>
  <SchemaSheet
    :open="open"
    :mode="mode"
    :record="target"
    :schema="schema"
    @update:open="open = $event"
  />
</template>

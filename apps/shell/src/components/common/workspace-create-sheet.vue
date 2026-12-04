<script lang="ts" setup>
import type { SchemaFieldContext } from '@operon/common-ui';

import { watch } from 'vue';

import {
  defineSchemaSheet,
  SchemaSheet,
  useAsyncAction,
} from '@operon/common-ui';

import { WORKSPACE_PLAN } from '#/api/core/workspace';
import { $t } from '#/locales';
import { normalizeSlug, useWorkspaceStore } from '#/store/workspace';

interface WorkspaceDraft {
  name: string;
  plan: string;
  slug: string;
}

defineOptions({ name: 'WorkspaceCreateSheet' });

const open = defineModel<boolean>('open', { default: false });

const workspaceStore = useWorkspaceStore();
const { execute } = useAsyncAction();

let slugEditedManually = false;

watch(open, (isOpen) => {
  if (isOpen) {
    slugEditedManually = false;
  }
});

const AVAILABLE_PLANS = [
  WORKSPACE_PLAN.FREE,
  WORKSPACE_PLAN.PRO,
  WORKSPACE_PLAN.ENTERPRISE,
].map((plan) => ({
  label: plan.charAt(0).toUpperCase() + plan.slice(1),
  value: plan,
}));

const schema = defineSchemaSheet<null, WorkspaceDraft>({
  actions: [
    {
      closeOnSuccess: true,
      key: 'cancel',
      label: () => $t('common.cancel'),
      placement: 'footer-right',
      variant: 'outline',
    },
    {
      disabledWhen: ({ form }: SchemaFieldContext<null, WorkspaceDraft>) =>
        String(form.name ?? '').trim().length < 2,
      key: 'submit',
      label: () => $t('page.workspace.create_btn'),
      placement: 'footer-right',
      submit: true,
      variant: 'default',
    },
  ],
  description: () => $t('page.workspace.create_workspace'),
  key: 'shell:workspace-create',
  onSubmit: async (values) => {
    const trimmedName = String(values.name ?? '').trim();
    const normalizedSlug = normalizeSlug(values.slug || trimmedName);
    const result = await execute(
      () =>
        workspaceStore.createWorkspace({
          name: trimmedName,
          plan: values.plan || WORKSPACE_PLAN.PRO,
          slug: normalizedSlug,
        }),
      {
        errorFallback: $t('page.workspace.create_failed'),
        success: $t('page.workspace.create_success', { name: trimmedName }),
        tracking: { action: 'createWorkspace', view: 'WorkspaceCreateSheet' },
      },
    );
    if (!result.ok) {
      throw new Error($t('page.workspace.create_failed'));
    }
  },
  sections: [
    {
      columns: 1,
      fields: [
        {
          component: 'Input',
          defaultValue: '',
          label: () => $t('page.workspace.col_name'),
          name: 'name',
          onEnterSubmit: true,
          onValueChange: (val, { setFieldValue }) => {
            if (!slugEditedManually) {
              setFieldValue('slug', normalizeSlug(String(val ?? '')));
            }
          },
          placeholder: 'e.g. Acme Corp',
          required: true,
          rules: (val) =>
            String(val ?? '').trim().length >= 2 ||
            $t('page.workspace.invalid_slug'),
        },
        {
          component: 'Input',
          defaultValue: '',
          label: () => $t('page.workspace.col_slug'),
          name: 'slug',
          onEnterSubmit: true,
          onValueChange: (val, { form, setFieldValue }) => {
            const clean = normalizeSlug(String(val ?? ''));
            const auto = normalizeSlug(String(form.name ?? ''));
            slugEditedManually = clean.length > 0 && clean !== auto;
            if (clean !== val) {
              setFieldValue('slug', clean);
            }
          },
          placeholder: 'e.g. acme-corp',
          required: true,
          rules: (val) => {
            const clean = normalizeSlug(String(val ?? ''));
            if (clean.length < 2) {
              return $t('page.workspace.invalid_slug');
            }
            const exists = workspaceStore.workspaces.some(
              (w) => w.slug.toLowerCase() === clean.toLowerCase(),
            );
            return exists ? $t('page.workspace.duplicate_slug') : true;
          },
        },
        {
          component: 'ToggleGroup',
          componentProps: { options: AVAILABLE_PLANS },
          defaultValue: WORKSPACE_PLAN.PRO,
          label: () => $t('page.workspace.col_plan'),
          name: 'plan',
        },
      ],
      id: 'workspace-create-form',
      kind: 'form',
    },
  ],
  title: () => $t('page.workspace.create_workspace'),
  widthClass: 'sm:max-w-[440px]',
});
</script>

<template>
  <SchemaSheet
    :open="open"
    mode="create"
    :schema="schema"
    @update:open="open = $event"
  />
</template>

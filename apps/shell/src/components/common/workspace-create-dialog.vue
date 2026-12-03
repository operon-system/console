<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';

import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  Input,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { WORKSPACE_PLAN } from '#/api/core/workspace';
import { $t } from '#/locales';
import { normalizeSlug, useWorkspaceStore } from '#/store/workspace';

defineOptions({ name: 'WorkspaceCreateDialog' });

const open = defineModel<boolean>('open', { default: false });

const workspaceStore = useWorkspaceStore();

const name = ref('');
const slug = ref('');
const plan = ref<string>(WORKSPACE_PLAN.PRO);
const isSlugTouched = ref(false);
const validationError = ref('');
const {
  clearError,
  error: submitError,
  execute,
  isLoading: isSubmitting,
} = useAsyncAction();
const errorMessage = computed(
  () => validationError.value || submitError.value?.message || '',
);

const AVAILABLE_PLANS = [
  WORKSPACE_PLAN.FREE,
  WORKSPACE_PLAN.PRO,
  WORKSPACE_PLAN.ENTERPRISE,
] as const;

watch(open, (isOpen) => {
  if (isOpen) {
    name.value = '';
    slug.value = '';
    plan.value = WORKSPACE_PLAN.PRO;
    isSlugTouched.value = false;
    validationError.value = '';
    clearError();
  }
});

function handleNameInput(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  name.value = value;
  validationError.value = '';
  clearError();
  if (!isSlugTouched.value) {
    slug.value = normalizeSlug(value);
  }
}

function handleSlugInput(event: Event) {
  isSlugTouched.value = true;
  validationError.value = '';
  clearError();
  slug.value = normalizeSlug((event.target as HTMLInputElement).value);
}

async function handleSubmit() {
  const trimmedName = name.value.trim();
  const normalizedSlug = normalizeSlug(slug.value || trimmedName);
  if (trimmedName.length < 2 || normalizedSlug.length < 2) {
    validationError.value = $t('page.workspace.invalid_slug');
    return;
  }

  validationError.value = '';
  const result = await execute(
    () =>
      workspaceStore.createWorkspace({
        name: trimmedName,
        plan: plan.value,
        slug: normalizedSlug,
      }),
    {
      errorFallback: $t('page.workspace.create_failed'),
      showErrorToast: false,
      success: $t('page.workspace.create_success', { name: trimmedName }),
      tracking: { action: 'createWorkspace', view: 'WorkspaceCreateDialog' },
    },
  );
  if (result.ok) {
    open.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[425px]">
      <DialogHeader>
        <DialogTitle>{{ $t('page.workspace.create_workspace') }}</DialogTitle>
      </DialogHeader>

      <FieldGroup class="gap-3.5 py-3">
        <Field :data-invalid="Boolean(errorMessage)" class="gap-1.5">
          <FieldLabel for="shell-ws-name" class="text-foreground">
            {{ $t('page.workspace.col_name') }}
          </FieldLabel>
          <Input
            id="shell-ws-name"
            :value="name"
            :aria-invalid="Boolean(errorMessage)"
            placeholder="e.g. Acme Corp"
            class="h-9"
            @input="handleNameInput"
          />
        </Field>

        <Field :data-invalid="Boolean(errorMessage)" class="gap-1.5">
          <FieldLabel for="shell-ws-slug" class="text-foreground">
            {{ $t('page.workspace.col_slug') }}
          </FieldLabel>
          <Input
            id="shell-ws-slug"
            :value="slug"
            :aria-invalid="Boolean(errorMessage)"
            placeholder="e.g. acme-corp"
            class="h-9"
            @input="handleSlugInput"
          />
        </Field>

        <Field class="gap-1.5">
          <FieldLabel class="text-foreground">
            {{ $t('page.workspace.col_plan') }}
          </FieldLabel>
          <ToggleGroup
            :model-value="plan"
            type="single"
            variant="outline"
            class="grid w-full grid-cols-3 gap-2"
            @update:model-value="(val) => val && (plan = String(val))"
          >
            <ToggleGroupItem
              v-for="item in AVAILABLE_PLANS"
              :key="item"
              :value="item"
              class="h-9 capitalize"
            >
              {{ item }}
            </ToggleGroupItem>
          </ToggleGroup>
        </Field>

        <FieldError v-if="errorMessage">{{ errorMessage }}</FieldError>
      </FieldGroup>

      <DialogFooter class="gap-2">
        <Button
          type="button"
          variant="outline"
          :disabled="isSubmitting"
          @click="open = false"
        >
          {{ $t('common.cancel') }}
        </Button>
        <Button type="button" :disabled="isSubmitting" @click="handleSubmit">
          {{
            isSubmitting
              ? $t('common.loading')
              : $t('page.workspace.create_btn')
          }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

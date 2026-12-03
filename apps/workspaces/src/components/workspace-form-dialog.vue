<script lang="ts" setup>
import type { WorkspaceRecord } from '../stores/workspaces';

import { computed, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { $t } from '../locales';
import { useWorkspacesStore } from '../stores/workspaces';

defineOptions({ name: 'WorkspaceFormDialog' });

const props = defineProps<{
  target: null | WorkspaceRecord;
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const workspacesStore = useWorkspacesStore();

const AVAILABLE_PLANS = ['free', 'pro', 'enterprise'] as const;

const formName = ref('');
const formSlug = ref('');
const formPlan = ref<string>('pro');
const formStatus = ref<'active' | 'archived' | 'suspended'>('active');
const isSlugTouched = ref(false);
const validationError = ref('');
const {
  clearError,
  error: submitError,
  execute,
  isLoading: isSubmitting,
} = useAsyncAction();
const formError = computed(
  () => validationError.value || submitError.value?.message || '',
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

watch(
  [open, () => props.target],
  ([isOpen, target]) => {
    if (!isOpen) return;
    if (target) {
      formName.value = target.name;
      formSlug.value = target.slug;
      formPlan.value = target.plan || 'pro';
      formStatus.value = target.status;
      isSlugTouched.value = true;
    } else {
      formName.value = '';
      formSlug.value = '';
      formPlan.value = kernel.auth.hasCloudAuth ? 'pro' : 'local';
      formStatus.value = 'active';
      isSlugTouched.value = false;
    }
    validationError.value = '';
    clearError();
  },
  { immediate: true },
);

function handleNameInput(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  formName.value = value;
  validationError.value = '';
  clearError();
  if (!isSlugTouched.value) {
    formSlug.value = toSlug(value);
  }
}

function handleSlugInput(event: Event) {
  isSlugTouched.value = true;
  validationError.value = '';
  clearError();
  formSlug.value = toSlug((event.target as HTMLInputElement).value);
}

async function handleSaveForm() {
  const trimmedName = formName.value.trim();
  const normalizedSlug = toSlug(formSlug.value || trimmedName);
  if (trimmedName.length < 2 || normalizedSlug.length < 2) {
    validationError.value = $t('workspaces.workspace_name_slug_required');
    return;
  }

  validationError.value = '';
  const isEditing = Boolean(props.target);
  const result = await execute(
    async () => {
      if (props.target) {
        return await workspacesStore.updateWorkspace(props.target.id, {
          name: trimmedName,
          plan: formPlan.value,
          slug: normalizedSlug,
          status: formStatus.value,
        });
      }
      return await workspacesStore.createWorkspace({
        name: trimmedName,
        plan: formPlan.value,
        slug: normalizedSlug,
      });
    },
    {
      errorFallback: $t('workspaces.workspace_update_failed'),
      showErrorToast: false,
      success: isEditing
        ? $t('workspaces.workspace_updated_success')
        : undefined,
      tracking: {
        action: isEditing ? 'updateWorkspace' : 'createWorkspace',
        view: 'WorkspaceFormDialog',
      },
    },
  );
  if (result.ok) {
    open.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[440px]">
      <DialogHeader>
        <DialogTitle>
          {{
            target
              ? $t('workspaces.edit_modal_title')
              : $t('workspaces.create_modal_title')
          }}
        </DialogTitle>
      </DialogHeader>

      <FieldGroup class="gap-3.5 py-2">
        <Field :data-invalid="Boolean(formError)" class="gap-1.5">
          <FieldLabel for="workspace-name">{{ $t('common.name') }}</FieldLabel>
          <Input
            id="workspace-name"
            :value="formName"
            :aria-invalid="Boolean(formError)"
            :placeholder="$t('workspaces.name_placeholder')"
            @input="handleNameInput"
          />
        </Field>

        <Field :data-invalid="Boolean(formError)" class="gap-1.5">
          <FieldLabel for="workspace-slug">Slug</FieldLabel>
          <Input
            id="workspace-slug"
            :value="formSlug"
            :aria-invalid="Boolean(formError)"
            :placeholder="$t('workspaces.slug_placeholder')"
            class="text-xs"
            @input="handleSlugInput"
          />
          <FieldDescription class="text-ui-caption">
            {{ $t('workspaces.slug_hint') }}
          </FieldDescription>
        </Field>

        <Field v-if="kernel.auth.hasCloudAuth" class="gap-1.5">
          <FieldLabel>{{ $t('workspaces.filter_plan') }}</FieldLabel>
          <ToggleGroup
            :model-value="formPlan"
            type="single"
            variant="outline"
            class="grid w-full grid-cols-3 gap-2"
            @update:model-value="(val) => val && (formPlan = String(val))"
          >
            <ToggleGroupItem
              v-for="item in AVAILABLE_PLANS"
              :key="item"
              :value="item"
              class="h-8 capitalize"
            >
              {{ item }}
            </ToggleGroupItem>
          </ToggleGroup>
        </Field>

        <Field v-if="target" class="gap-1.5">
          <FieldLabel>{{ $t('common.status') }}</FieldLabel>
          <Select v-model="formStatus">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="active">
                  {{ $t('common.active') }}
                </SelectItem>
                <SelectItem value="archived">
                  {{ $t('workspaces.status_archived') }}
                </SelectItem>
                <SelectItem value="suspended">
                  {{ $t('common.suspended') }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <FieldError v-if="formError">{{ formError }}</FieldError>
      </FieldGroup>

      <DialogFooter>
        <Button variant="outline" size="sm" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button size="sm" :disabled="isSubmitting" @click="handleSaveForm">
          {{ target ? $t('common.save') : $t('workspaces.create_submit_btn') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

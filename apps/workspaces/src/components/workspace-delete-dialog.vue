<script lang="ts" setup>
import type { WorkspaceRecord } from '../stores/workspaces';

import { computed, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Field,
  FieldError,
  FieldLabel,
  Input,
} from '@operon-core/shadcn-ui';

import { $t } from '../locales';
import { useWorkspacesStore } from '../stores/workspaces';

defineOptions({ name: 'WorkspaceDeleteDialog' });

const props = defineProps<{
  target: null | WorkspaceRecord;
}>();

const emit = defineEmits<{
  deleted: [id: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const workspacesStore = useWorkspacesStore();

const confirmSlugInput = ref('');
const validationError = ref('');
const {
  clearError,
  error: deleteSubmitError,
  execute,
  isLoading: isDeleting,
} = useAsyncAction();
const deleteError = computed(
  () => validationError.value || deleteSubmitError.value?.message || '',
);

watch(
  [open, () => props.target],
  ([isOpen]) => {
    if (!isOpen) return;
    confirmSlugInput.value = '';
    validationError.value = '';
    clearError();
  },
  { immediate: true },
);

async function handleConfirmDelete() {
  if (!props.target) return;
  if (confirmSlugInput.value.trim() !== props.target.slug) {
    validationError.value = $t('workspaces.confirm_slug_mismatch');
    return;
  }

  validationError.value = '';
  const targetId = props.target.id;
  const result = await execute(
    () => workspacesStore.deleteWorkspace(targetId),
    {
      errorFallback: $t('workspaces.workspace_delete_failed'),
      showErrorToast: false,
      tracking: { action: 'deleteWorkspace', view: 'WorkspaceDeleteDialog' },
    },
  );
  if (result.ok) {
    open.value = false;
    emit('deleted', targetId);
  }
}
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('workspaces.delete_modal_title') }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {{ $t('workspaces.delete_modal_warning') }}
        </AlertDialogDescription>
      </AlertDialogHeader>

      <Field :data-invalid="Boolean(deleteError)" class="gap-2 py-2">
        <FieldLabel for="confirm-delete-ws-slug" class="text-xs">
          {{ $t('workspaces.delete_confirm_prompt') }}
          <code class="ml-1 rounded bg-muted px-1.5 py-0.5">
            {{ target?.slug }}
          </code>
        </FieldLabel>
        <Input
          id="confirm-delete-ws-slug"
          v-model="confirmSlugInput"
          :aria-invalid="Boolean(deleteError)"
          :placeholder="target?.slug"
          class="text-xs"
        />
        <FieldError v-if="deleteError">{{ deleteError }}</FieldError>
      </Field>

      <AlertDialogFooter>
        <AlertDialogCancel @click="open = false">
          {{ $t('common.cancel') }}
        </AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          :disabled="isDeleting"
          @click.prevent="handleConfirmDelete"
        >
          {{ $t('workspaces.confirm_delete_btn') }}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>

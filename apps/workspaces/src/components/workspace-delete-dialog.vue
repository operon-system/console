<script lang="ts" setup>
import type { WorkspaceRecord } from '../stores/workspaces';

import { watch } from 'vue';

import { ConfirmActionDialog, useAsyncAction } from '@operon/common-ui';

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
const {
  clearError,
  error: deleteSubmitError,
  execute,
  isLoading: isDeleting,
} = useAsyncAction();

watch(
  [open, () => props.target],
  ([isOpen]) => {
    if (isOpen) {
      clearError();
    }
  },
  { immediate: true },
);

async function handleConfirmDelete() {
  if (!props.target) return;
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
  <ConfirmActionDialog
    v-model:open="open"
    :cancel-text="$t('common.cancel')"
    :confirm-match="target?.slug"
    :confirm-match-label="$t('workspaces.delete_confirm_prompt')"
    :confirm-match-mismatch="$t('workspaces.confirm_slug_mismatch')"
    :confirm-text="$t('workspaces.confirm_delete_btn')"
    :description="$t('workspaces.delete_modal_warning')"
    :error="deleteSubmitError?.message"
    :loading="isDeleting"
    :title="$t('workspaces.delete_modal_title')"
    @confirm="handleConfirmDelete"
  />
</template>

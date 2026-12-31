<script lang="ts" setup>
import { watch } from 'vue';

import { ConfirmActionDialog, useAsyncAction } from '@operon/common-ui';

import { $t } from '../locales';
import { useSecretsStore } from '../stores/secrets';

defineOptions({ name: 'SecretDeleteDialog' });

const props = defineProps<{
  targetName: null | string;
}>();

const emit = defineEmits<{
  deleted: [name: string, message: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useSecretsStore();
const { clearError, error, execute, isLoading } = useAsyncAction();

watch(
  [open, () => props.targetName],
  ([isOpen]) => {
    if (isOpen) {
      clearError();
    }
  },
  { immediate: true },
);

async function handleConfirm() {
  const name = props.targetName;
  if (!name) return;

  const result = await execute(() => store.deleteSecret(name), {
    errorFallback: $t('secrets.delete_failed'),
    showErrorToast: false,
    tracking: { action: 'deleteSecret', view: 'SecretDeleteDialog' },
  });
  if (result.ok && result.data) {
    open.value = false;
    emit('deleted', name, result.data.message);
  }
}
</script>

<template>
  <ConfirmActionDialog
    v-model:open="open"
    :cancel-text="$t('common.cancel')"
    :confirm-text="$t('common.delete')"
    :description="$t('secrets.delete_desc', { name: targetName || '' })"
    :disabled="!targetName"
    :error="error?.message"
    :loading="isLoading"
    :title="$t('secrets.delete_title')"
    @confirm="handleConfirm"
  >
    <div
      v-if="targetName"
      class="border-border bg-muted/40 rounded-md border px-3 py-2 font-mono text-xs"
    >
      {{ targetName }}
    </div>
  </ConfirmActionDialog>
</template>

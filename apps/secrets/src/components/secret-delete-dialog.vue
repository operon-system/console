<script lang="ts" setup>
import { watch } from 'vue';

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
} from '@operon-core/shadcn-ui';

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
const { clearError, execute, isLoading } = useAsyncAction();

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
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('secrets.delete_title') }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {{ $t('secrets.delete_desc', { name: targetName || '' }) }}
        </AlertDialogDescription>
      </AlertDialogHeader>

      <div
        v-if="targetName"
        class="border-border bg-muted/40 rounded-md border px-3 py-2 font-mono text-xs"
      >
        {{ targetName }}
      </div>

      <AlertDialogFooter>
        <AlertDialogCancel :disabled="isLoading" @click="open = false">
          {{ $t('common.cancel') }}
        </AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          :disabled="isLoading || !targetName"
          @click.prevent="handleConfirm"
        >
          {{ $t('common.delete') }}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>

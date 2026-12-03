<script lang="ts" setup>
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

defineOptions({ name: 'RunDeleteDialog' });

defineProps<{
  deleting?: boolean;
  open: boolean;
  runNumber?: number | string;
}>();

const emit = defineEmits<{
  confirm: [];
  'update:open': [value: boolean];
}>();
</script>

<template>
  <AlertDialog
    :open="open"
    @update:open="(val: boolean) => emit('update:open', val)"
  >
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('actions.delete_run_title') }}
        </AlertDialogTitle>
        <AlertDialogDescription v-if="runNumber !== undefined">
          {{ $t('actions.delete_run_desc', { num: runNumber }) }}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="deleting">
          {{ $t('actions.cancel_btn') }}
        </AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          :disabled="deleting"
          @click="emit('confirm')"
        >
          {{ $t('actions.delete_run_btn') }}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>

<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import { ConfirmActionDialog } from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  Checkbox,
  Label,
} from '@operon-core/shadcn-ui';

import { AlertTriangle } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'BrowserDeleteDialog' });

const props = defineProps<{
  loading?: boolean;
  targets: BrowserProfileRecord[];
}>();

const emit = defineEmits<{
  confirm: [force: boolean];
}>();

const open = defineModel<boolean>('open', { default: false });

const forceStop = ref(false);

const hasRunning = computed(() => props.targets.some((t) => t.isRunning));
const isBatch = computed(() => props.targets.length > 1);

watch(open, (isOpen) => {
  if (isOpen) {
    forceStop.value = false;
  }
});
</script>

<template>
  <ConfirmActionDialog
    v-model:open="open"
    :cancel-text="$t('common.cancel')"
    :confirm-text="$t('browsers.action_move_trash')"
    :description="$t('browsers.delete_desc')"
    :disabled="hasRunning && !forceStop"
    :loading="loading"
    :title="
      isBatch
        ? $t('browsers.delete_batch_title', { count: targets.length })
        : $t('browsers.delete_title')
    "
    @confirm="emit('confirm', forceStop)"
  >
    <Alert v-if="hasRunning" variant="warning">
      <AlertTriangle />
      <AlertDescription class="flex flex-col gap-2.5">
        <p>{{ $t('browsers.delete_running_warn') }}</p>
        <Label class="flex cursor-pointer items-center gap-2 font-medium">
          <Checkbox
            :model-value="forceStop"
            @update:model-value="(v) => (forceStop = Boolean(v))"
          />
          <span>{{ $t('browsers.delete_force_label') }}</span>
        </Label>
      </AlertDescription>
    </Alert>
  </ConfirmActionDialog>
</template>

<script setup lang="ts">
import type { WorkspaceRecord } from '../stores/workspaces';

import { computed } from 'vue';

import { OperonVxeBulkBar } from '@operon/common-ui';

import { Button } from '@operon-core/shadcn-ui';

import { Download, Trash2 } from '@lucide/vue';

import { $t } from '../locales';

const props = defineProps<{
  selectedWorkspaces: WorkspaceRecord[];
}>();

const emit = defineEmits<{
  bulkDelete: [];
  clear: [];
  exportCsv: [];
}>();

const deletableCount = computed(
  () => props.selectedWorkspaces.filter((w) => w.id !== 'local-default').length,
);
</script>

<template>
  <OperonVxeBulkBar
    :count="selectedWorkspaces.length"
    :selected-label="
      $t('workspaces.selected_count', {
        count: selectedWorkspaces.length,
      })
    "
    @clear="emit('clear')"
  >
    <Button
      variant="ghost"
      size="sm"
      class="h-8 text-xs"
      @click="emit('exportCsv')"
    >
      <Download data-icon="inline-start" class="text-muted-foreground" />
      CSV
    </Button>

    <Button
      variant="ghost"
      size="sm"
      class="text-destructive hover:text-destructive h-8 text-xs"
      :disabled="deletableCount === 0"
      @click="emit('bulkDelete')"
    >
      <Trash2 data-icon="inline-start" />
      {{ $t('workspaces.bulk_delete_btn') }}
    </Button>
  </OperonVxeBulkBar>
</template>

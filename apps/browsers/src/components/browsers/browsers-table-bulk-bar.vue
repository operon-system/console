<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';

import { DataTableBulkBar } from '@operon/common-ui';

import { Button } from '@operon-core/shadcn-ui';

import { Download, Play, Square, Trash2 } from '@lucide/vue';

import { $t } from '../../locales';

defineProps<{
  selectedBrowsers: BrowserProfileRecord[];
}>();

const emit = defineEmits<{
  batchDelete: [];
  batchLaunch: [];
  batchStop: [];
  clear: [];
  exportCsv: [];
}>();
</script>

<template>
  <DataTableBulkBar
    :count="selectedBrowsers.length"
    :selected-label="
      $t('browsers.selected_count', {
        count: selectedBrowsers.length,
      })
    "
    @clear="emit('clear')"
  >
    <Button
      variant="ghost"
      size="sm"
      class="h-8 text-xs"
      @click="emit('batchLaunch')"
    >
      <Play class="mr-1.5 size-3.5 text-emerald-500" />
      {{ $t('browsers.browser_batch_run_btn') }}
    </Button>

    <Button
      variant="ghost"
      size="sm"
      class="h-8 text-xs"
      @click="emit('batchStop')"
    >
      <Square class="mr-1.5 size-3.5 text-amber-500" />
      {{ $t('browsers.browser_batch_stop_btn') }}
    </Button>

    <Button
      variant="ghost"
      size="sm"
      class="h-8 text-xs"
      @click="emit('exportCsv')"
    >
      <Download class="mr-1.5 size-3.5" />
      CSV
    </Button>

    <Button
      variant="ghost"
      size="sm"
      class="text-destructive hover:text-destructive h-8 text-xs"
      @click="emit('batchDelete')"
    >
      <Trash2 class="mr-1.5 size-3.5" />
      {{ $t('browsers.batch_delete') }}
    </Button>
  </DataTableBulkBar>
</template>

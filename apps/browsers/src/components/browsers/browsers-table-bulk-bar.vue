<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';

import { OperonVxeBulkBar } from '@operon/common-ui';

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
  <OperonVxeBulkBar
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
      <Play data-icon="inline-start" class="text-success" />
      {{ $t('browsers.browser_batch_run_btn') }}
    </Button>

    <Button
      variant="ghost"
      size="sm"
      class="h-8 text-xs"
      @click="emit('batchStop')"
    >
      <Square data-icon="inline-start" class="text-warning" />
      {{ $t('browsers.browser_batch_stop_btn') }}
    </Button>

    <Button
      variant="ghost"
      size="sm"
      class="h-8 text-xs"
      @click="emit('exportCsv')"
    >
      <Download data-icon="inline-start" />
      CSV
    </Button>

    <Button
      variant="ghost"
      size="sm"
      class="text-destructive hover:text-destructive h-8 text-xs"
      @click="emit('batchDelete')"
    >
      <Trash2 data-icon="inline-start" />
      {{ $t('browsers.batch_delete') }}
    </Button>
  </OperonVxeBulkBar>
</template>

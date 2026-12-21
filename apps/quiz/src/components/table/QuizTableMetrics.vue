<script lang="ts" setup>
import type { FooterMetricItem } from '@operon/common-ui';

import { OperonVxeFooterMetrics } from '@operon/common-ui';

withDefaults(
  defineProps<{
    initialLoading?: boolean;
    items: FooterMetricItem[];
    loaded?: number;
    loading?: boolean;
    selectedFilters: Record<string, string[]>;
    total?: number;
  }>(),
  {
    initialLoading: false,
    loaded: undefined,
    loading: false,
    total: undefined,
  },
);

const emit = defineEmits<{
  applyPreset: [columnId?: string, value?: string];
}>();
</script>

<template>
  <OperonVxeFooterMetrics
    :initial-loading="initialLoading"
    :items="items"
    :loaded="loaded"
    :loading="loading"
    :selected-filters="selectedFilters"
    :total="total"
    @apply-preset="(col, val) => emit('applyPreset', col, val)"
  />
</template>

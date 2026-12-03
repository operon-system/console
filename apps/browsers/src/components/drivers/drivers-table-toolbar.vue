<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type {
  DataTableDensity,
  DataTableFeatures,
  DataTableFilterField,
} from '@operon/common-ui';

import type { DriverReleaseItem } from '../../api/browsers';

import { computed } from 'vue';

import { DataTableToolbar } from '@operon/common-ui';

import { CheckCircle2, CircleDot, Cpu, Download } from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  actionsDisabled?: boolean;
  density: DataTableDensity;
  drivers: DriverReleaseItem[];
  isFiltered: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  table: VueTable<DataTableFeatures, DriverReleaseItem>;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  reset: [];
  'update:density': [value: DataTableDensity];
}>();

const stateOptions = computed(() => [
  {
    icon: CheckCircle2,
    label: $t('browsers.drivers_state_installed'),
    value: 'installed',
  },
  {
    icon: Download,
    label: $t('browsers.drivers_state_available'),
    value: 'available',
  },
]);

const channelOptions = computed(() => {
  const unique = [...new Set(props.drivers.map((d) => d.channel))].toSorted();
  return unique.map((ch) => ({
    icon: Cpu,
    label: ch.toUpperCase(),
    value: ch,
  }));
});

const statusOptions = computed(() => {
  const unique = [...new Set(props.drivers.map((d) => d.status))].toSorted();
  return unique.map((st) => ({
    label: st,
    value: st,
  }));
});

const filterFields = computed<DataTableFilterField[]>(() => {
  const fields: DataTableFilterField[] = [
    {
      columnId: 'installed',
      icon: CheckCircle2,
      options: stateOptions.value,
      title: $t('browsers.drivers_col_state'),
    },
  ];
  if (channelOptions.value.length > 0) {
    fields.push({
      columnId: 'channel',
      icon: Cpu,
      options: channelOptions.value,
      title: $t('browsers.drivers_col_channel'),
    });
  }
  if (statusOptions.value.length > 0) {
    fields.push({
      columnId: 'status',
      icon: CircleDot,
      options: statusOptions.value,
      title: $t('browsers.drivers_col_status'),
    });
  }
  return fields;
});
</script>

<template>
  <DataTableToolbar
    :actions-disabled="actionsDisabled"
    :density="density"
    :fields="filterFields"
    :on-refresh="onRefresh"
    :refreshing="refreshing"
    search-column-id="version"
    :search-placeholder="$t('browsers.drivers_filter_placeholder')"
    :table="table"
    @reset="emit('reset')"
    @update:density="(v: DataTableDensity) => emit('update:density', v)"
  />
</template>

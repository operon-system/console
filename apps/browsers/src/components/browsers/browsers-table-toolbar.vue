<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type {
  DataTableDensity,
  DataTableFeatures,
  DataTableFilterField,
} from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';

import { computed } from 'vue';

import { DataTableToolbar } from '@operon/common-ui';

import {
  CircleDot,
  Cloud,
  HardDrive,
  Laptop,
  Shield,
  Wifi,
} from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  density: DataTableDensity;
  isFiltered: boolean;
  table: VueTable<DataTableFeatures, BrowserProfileRecord>;
}

defineProps<Props>();

const emit = defineEmits<{
  reset: [];
  'update:density': [value: DataTableDensity];
}>();

const statusOptions = computed(() => [
  { label: $t('browsers.status_online'), value: 'online' },
  { label: $t('browsers.status_offline'), value: 'offline' },
]);

const sourceOptions = computed(() => [
  {
    icon: HardDrive,
    label: $t('browsers.source_local'),
    value: 'local',
  },
  {
    icon: Cloud,
    label: $t('browsers.source_cloud'),
    value: 'cloud',
  },
]);

const proxyOptions = computed(() => [
  {
    icon: Shield,
    label: $t('browsers.browser_filter_proxied'),
    value: 'proxied',
  },
  {
    icon: Wifi,
    label: $t('browsers.browser_filter_direct'),
    value: 'direct',
  },
]);

const platformOptions = [
  { icon: Laptop, label: 'Windows', value: 'windows' },
  { icon: Laptop, label: 'macOS', value: 'macos' },
  { icon: Laptop, label: 'Linux', value: 'linux' },
];

const filterFields = computed<DataTableFilterField[]>(() => [
  {
    columnId: 'status',
    icon: CircleDot,
    options: statusOptions.value,
    title: $t('browsers.filter_status'),
  },
  {
    columnId: 'source',
    icon: HardDrive,
    options: sourceOptions.value,
    title: $t('browsers.filter_source'),
  },
  {
    columnId: 'proxy',
    icon: Shield,
    options: proxyOptions.value,
    title: $t('browsers.filter_proxy'),
  },
  {
    columnId: 'platform',
    icon: Laptop,
    options: platformOptions,
    title: $t('browsers.browser_filter_platform'),
  },
]);
</script>

<template>
  <DataTableToolbar
    :density="density"
    :fields="filterFields"
    search-column-id="name"
    :search-placeholder="$t('browsers.search_placeholder')"
    :table="table"
    @reset="emit('reset')"
    @update:density="(val) => emit('update:density', val)"
  />
</template>

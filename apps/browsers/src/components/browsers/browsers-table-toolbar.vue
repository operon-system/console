<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type {
  DataTableDensity,
  DataTableFeatures,
  DataTableFilterField,
} from '@operon/common-ui';

import type { BrowserProfileRecord } from '../../api/browsers';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import {
  DataTableActiveFilters,
  DataTableDensityToggle,
  DataTableFilterMenu,
  DataTableViewOptions,
} from '@operon/common-ui';

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Kbd,
} from '@operon-core/shadcn-ui';

import {
  CircleDot,
  Cloud,
  HardDrive,
  Laptop,
  Search,
  Shield,
  Wifi,
  X,
} from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  density: DataTableDensity;
  isFiltered: boolean;
  table: VueTable<DataTableFeatures, BrowserProfileRecord>;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  reset: [];
  'update:density': [value: DataTableDensity];
}>();

const searchWrapperRef = ref<HTMLElement | null>(null);

const searchQuery = computed(
  () => (props.table.getColumn('name')?.getFilterValue() as string) ?? '',
);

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

function setSearch(value: number | string) {
  props.table.getColumn('name')?.setFilterValue(String(value) || undefined);
}

function handleGlobalSlash(e: KeyboardEvent) {
  if (
    e.key !== '/' ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    !searchWrapperRef.value?.offsetParent ||
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(
      (e.target as HTMLElement | null)?.tagName ?? '',
    )
  ) {
    return;
  }
  e.preventDefault();
  searchWrapperRef.value.querySelector('input')?.focus();
}

onMounted(() => window.addEventListener('keydown', handleGlobalSlash));
onBeforeUnmount(() => window.removeEventListener('keydown', handleGlobalSlash));
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      class="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between"
    >
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <div ref="searchWrapperRef" class="w-full sm:w-[230px] lg:w-[260px]">
          <InputGroup class="bg-background h-8">
            <InputGroupAddon align="inline-start" class="pointer-events-none">
              <Search class="size-3.5 opacity-70" />
            </InputGroupAddon>
            <InputGroupInput
              :model-value="searchQuery"
              :placeholder="$t('browsers.search_placeholder')"
              class="h-full text-ui-input"
              @update:model-value="setSearch"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                v-if="searchQuery"
                size="icon-xs"
                variant="ghost"
                :title="$t('common.clear')"
                @click="setSearch('')"
              >
                <X class="size-3.5" />
              </InputGroupButton>
              <Kbd v-else class="pointer-events-none text-ui-caption">/</Kbd>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <DataTableFilterMenu :fields="filterFields" :table="table" />
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <DataTableDensityToggle
          :model-value="density"
          @update:model-value="(val) => emit('update:density', val)"
        />
        <DataTableViewOptions :table="table" />
      </div>
    </div>

    <DataTableActiveFilters :fields="filterFields" :table="table" />
  </div>
</template>

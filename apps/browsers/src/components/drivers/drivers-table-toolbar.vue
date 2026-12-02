<script setup lang="ts">
import type { VueTable } from '@tanstack/vue-table';

import type {
  DataTableDensity,
  DataTableFeatures,
  DataTableFilterField,
} from '@operon/common-ui';

import type { DriverReleaseItem } from '../../api/browsers';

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

import { CheckCircle2, CircleDot, Cpu, Download, Search, X } from '@lucide/vue';

import { $t } from '../../locales';

interface Props {
  density: DataTableDensity;
  drivers: DriverReleaseItem[];
  isFiltered: boolean;
  table: VueTable<DataTableFeatures, DriverReleaseItem>;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  reset: [];
  'update:density': [value: DataTableDensity];
}>();

const searchWrapperRef = ref<HTMLElement | null>(null);

const searchQuery = computed(
  () => (props.table.getColumn('version')?.getFilterValue() as string) ?? '',
);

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

function setSearch(value: number | string) {
  props.table.getColumn('version')?.setFilterValue(String(value) || undefined);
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
              :placeholder="$t('browsers.drivers_filter_placeholder')"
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
          @update:model-value="
            (v: DataTableDensity) => emit('update:density', v)
          "
        />
        <DataTableViewOptions :table="table" />
      </div>
    </div>

    <DataTableActiveFilters :fields="filterFields" :table="table" />
  </div>
</template>

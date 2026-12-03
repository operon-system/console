<script setup lang="ts" generic="TData extends RowData">
import type { RowData, VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';
import type { DataTableDensity, DataTableFilterField } from './types';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { $t } from '@operon/locales';

import {
  Button,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Kbd,
  Spinner,
} from '@operon-core/shadcn-ui';

import { Download, RefreshCw, Search, Upload, X } from '@lucide/vue';

import DataTableActiveFilters from './data-table-active-filters.vue';
import DataTableDensityToggle from './data-table-density-toggle.vue';
import DataTableFilterMenu from './data-table-filter-menu.vue';
import DataTableViewOptions from './data-table-view-options.vue';

const props = withDefaults(
  defineProps<{
    actionsDisabled?: boolean;
    clearSearchLabel?: string;
    density: DataTableDensity;
    exportLabel?: string;
    fields: DataTableFilterField[];
    hasExtraFilters?: boolean;
    importLabel?: string;
    onExportCsv?: () => void;
    onImportCsv?: () => void;
    onRefresh?: () => void;
    refreshing?: boolean;
    searchColumnId: string;
    searchPlaceholder: string;
    table: VueTable<DataTableFeatures, TData>;
  }>(),
  {
    actionsDisabled: false,
    clearSearchLabel: undefined,
    exportLabel: undefined,
    hasExtraFilters: false,
    importLabel: undefined,
    onExportCsv: undefined,
    onImportCsv: undefined,
    onRefresh: undefined,
    refreshing: false,
  },
);

const emit = defineEmits<{
  reset: [];
  'update:density': [value: DataTableDensity];
}>();

const searchWrapperRef = ref<HTMLElement | null>(null);

const searchQuery = computed(
  () =>
    (props.table.getColumn(props.searchColumnId)?.getFilterValue() as string) ??
    '',
);

const resolvedClearLabel = computed(
  () => props.clearSearchLabel || $t('common.clear'),
);

function setSearch(value: number | string) {
  props.table
    .getColumn(props.searchColumnId)
    ?.setFilterValue(String(value) || undefined);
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
              <Search class="opacity-70" />
            </InputGroupAddon>
            <InputGroupInput
              :model-value="searchQuery"
              :placeholder="searchPlaceholder"
              class="h-full text-ui-input"
              @update:model-value="setSearch"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                v-if="searchQuery"
                size="icon-xs"
                variant="ghost"
                :aria-label="resolvedClearLabel"
                :title="resolvedClearLabel"
                @click="setSearch('')"
              >
                <X />
              </InputGroupButton>
              <Kbd v-else class="pointer-events-none text-ui-caption">/</Kbd>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <DataTableFilterMenu :fields="fields" :table="table" />

        <slot name="filters-extra"></slot>
      </div>

      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <slot name="actions-extra"></slot>
        <Button
          v-if="onRefresh"
          variant="outline"
          size="sm"
          data-testid="data-table-refresh"
          class="text-muted-foreground hover:text-foreground font-normal"
          :disabled="actionsDisabled || refreshing"
          @click="onRefresh()"
        >
          <Spinner v-if="refreshing" data-icon="inline-start" />
          <RefreshCw v-else data-icon="inline-start" />
          <span class="hidden sm:inline">{{ $t('common.refresh') }}</span>
        </Button>
        <Button
          v-if="onImportCsv"
          variant="outline"
          size="sm"
          data-testid="data-table-import-csv"
          class="text-muted-foreground hover:text-foreground font-normal"
          :disabled="actionsDisabled"
          @click="onImportCsv()"
        >
          <Upload data-icon="inline-start" />
          <span class="hidden sm:inline">
            {{ importLabel || $t('common.table.importCsv') }}
          </span>
        </Button>
        <Button
          v-if="onExportCsv"
          variant="outline"
          size="sm"
          data-testid="data-table-export-csv"
          class="text-muted-foreground hover:text-foreground font-normal"
          :disabled="actionsDisabled"
          @click="onExportCsv()"
        >
          <Download data-icon="inline-start" />
          <span class="hidden sm:inline">
            {{ exportLabel || $t('common.table.exportCsv') }}
          </span>
        </Button>
        <DataTableDensityToggle
          :model-value="density"
          @update:model-value="
            (val: DataTableDensity) => emit('update:density', val)
          "
        />
        <DataTableViewOptions :table="table" />
      </div>
    </div>

    <DataTableActiveFilters
      :fields="fields"
      :has-extra-filters="hasExtraFilters"
      :table="table"
      @reset="emit('reset')"
    />
  </div>
</template>

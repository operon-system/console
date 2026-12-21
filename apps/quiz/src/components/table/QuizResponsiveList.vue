<script lang="ts" setup>
import type {
  OperonVxeGridExpose,
  TableFilterField,
  TableRowActionGroup,
  VxeColumnFixed,
  VxeGridProps,
  VxeShadcnColumnOption,
  VxeTableDefines,
  VxeTableDensity,
} from '@operon/common-ui';

import { ref } from 'vue';

import {
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
} from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Card,
  CardContent,
  CardHeader,
  Skeleton,
} from '@operon-core/shadcn-ui';

import { XCircle } from '@lucide/vue';

defineOptions({ name: 'QuizResponsiveList' });

withDefaults(
  defineProps<{
    bulkActions: TableRowActionGroup[];
    bulkLabel: string;
    columnsCustomized: boolean;
    contextMenuEnabled: boolean;
    currentPage: number;
    density: VxeTableDensity;
    displayedCount: number;
    errorMessage?: null | string;
    errorTitle?: string;
    facetCounts: Record<string, Map<string, number>>;
    filterFields: TableFilterField[];
    gridOptions: VxeGridProps<any>;
    infiniteScroll: boolean;
    initialLoading: boolean;
    isDesktopOrTablet: boolean;
    loading: boolean;
    maximized: boolean;
    onClearSelection: () => void;
    onRefresh: () => void;
    onToggleContextMenu: () => void;
    onToggleInfiniteScroll: () => void;
    onToggleMaximize: () => void;
    pageSize: number;
    searchPlaceholder: string;
    searchValue: string;
    selectedCount: number;
    selectedFilters: Record<string, string[]>;
    selectedLabel: string;
    toolbarColumns: VxeShadcnColumnOption[];
    totalRows: number;
  }>(),
  {
    errorMessage: null,
    errorTitle: '',
  },
);

const emit = defineEmits<{
  cellDblclick: [params: VxeTableDefines.CellDblclickEventParams<any>];
  checkboxChange: [];
  clearAllFilters: [];
  clearFilterField: [columnId: string];
  reorderColumns: [orderedFields: string[]];
  resetColumns: [];
  scrollBoundary: [params: VxeTableDefines.ScrollBoundaryEventParams<any>];
  sortChange: [params: VxeTableDefines.SortChangeEventParams<any>];
  toggleColumn: [field: string, visible: boolean];
  toggleColumnFixed: [field: string, fixed: VxeColumnFixed];
  toggleFilter: [columnId: string, value: string];
  updateCurrentPage: [page: number];
  updateDensity: [density: VxeTableDensity];
  updatePageSize: [size: number];
  updateSearchValue: [value: string];
}>();

const innerGridRef = ref<null | OperonVxeGridExpose<any>>(null);

defineExpose({
  gridRef: innerGridRef,
});
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <Alert v-if="errorMessage" variant="destructive" aria-live="polite">
      <XCircle />
      <AlertTitle v-if="errorTitle">{{ errorTitle }}</AlertTitle>
      <AlertDescription class="break-words">
        {{ errorMessage }}
      </AlertDescription>
    </Alert>

    <OperonVxeGrid
      v-if="isDesktopOrTablet"
      ref="innerGridRef"
      class="min-h-0 flex-1"
      :initial-loading="initialLoading"
      :maximized="maximized"
      :options="gridOptions"
      @cell-dblclick="(p) => emit('cellDblclick', p)"
      @checkbox-change="emit('checkboxChange')"
      @scroll-boundary="(p) => emit('scrollBoundary', p)"
      @sort-change="(p) => emit('sortChange', p)"
    >
      <template #toolbar>
        <OperonVxeToolbar
          :bulk-actions="bulkActions"
          :bulk-label="bulkLabel"
          :columns="toolbarColumns"
          :columns-customized="columnsCustomized"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :infinite-scroll="infiniteScroll"
          :loading="loading && !initialLoading"
          :maximized="maximized"
          :on-clear-selection="onClearSelection"
          :on-refresh="onRefresh"
          :on-toggle-context-menu="onToggleContextMenu"
          :on-toggle-infinite-scroll="onToggleInfiniteScroll"
          :on-toggle-maximize="onToggleMaximize"
          :search-placeholder="searchPlaceholder"
          :search-value="searchValue"
          :selected-count="selectedCount"
          :selected-filters="selectedFilters"
          :selected-label="selectedLabel"
          @clear-all-filters="emit('clearAllFilters')"
          @clear-filter-field="(id) => emit('clearFilterField', id)"
          @reorder-columns="(fields) => emit('reorderColumns', fields)"
          @reset-columns="emit('resetColumns')"
          @toggle-column="
            (field, visible) => emit('toggleColumn', field, visible)
          "
          @toggle-column-fixed="
            (field, fixed) => emit('toggleColumnFixed', field, fixed)
          "
          @toggle-filter="(id, value) => emit('toggleFilter', id, value)"
          @update:density="(d) => emit('updateDensity', d)"
          @update:search-value="(v) => emit('updateSearchValue', v)"
        >
          <template #filters-extra>
            <slot name="toolbar-extra"></slot>
          </template>
        </OperonVxeToolbar>
      </template>

      <template
        v-for="slotName in Object.keys($slots)"
        :key="slotName"
        #[slotName]="slotProps"
      >
        <slot
          v-if="
            slotName !== 'toolbar-extra' &&
            slotName !== 'mobile-toolbar-extra' &&
            slotName !== 'mobile-banner' &&
            slotName !== 'mobile-cards'
          "
          :name="slotName"
          v-bind="slotProps ?? {}"
        ></slot>
      </template>

      <template #pagination>
        <OperonVxePagination
          v-if="!infiniteScroll"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 50]"
          :total="totalRows"
          @update:current-page="(p) => emit('updateCurrentPage', p)"
          @update:page-size="(s) => emit('updatePageSize', s)"
        />
      </template>
    </OperonVxeGrid>

    <div v-else class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <div class="shrink-0">
        <OperonVxeToolbar
          :columns="[]"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :loading="loading && !initialLoading"
          :search-placeholder="searchPlaceholder"
          :search-value="searchValue"
          :selected-filters="selectedFilters"
          :show-density="false"
          @clear-all-filters="emit('clearAllFilters')"
          @clear-filter-field="(id) => emit('clearFilterField', id)"
          @toggle-filter="(id, value) => emit('toggleFilter', id, value)"
          @update:search-value="(v) => emit('updateSearchValue', v)"
        >
          <template #filters-extra>
            <slot name="mobile-toolbar-extra"></slot>
          </template>
        </OperonVxeToolbar>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto pb-1">
        <slot name="mobile-banner"></slot>

        <div
          v-if="initialLoading && displayedCount === 0"
          class="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <Card v-for="i in 3" :key="i" class="gap-3 py-4">
            <CardHeader class="gap-2 px-4">
              <Skeleton class="h-5 w-28" />
              <Skeleton class="h-5 w-4/5" />
            </CardHeader>
            <CardContent class="px-4">
              <Skeleton class="h-10 w-full" />
            </CardContent>
          </Card>
        </div>

        <div
          v-else-if="displayedCount === 0"
          class="flex h-full min-h-[240px] items-center justify-center rounded-xl border border-border/70 bg-card p-5"
        >
          <slot name="empty"></slot>
        </div>

        <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <slot name="mobile-cards"></slot>
        </div>
      </div>

      <div
        class="flex shrink-0 flex-col gap-2 rounded-lg border border-border/70 bg-card px-3 py-2"
      >
        <slot name="footer"></slot>
        <OperonVxePagination
          v-if="totalRows > pageSize"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 50]"
          :total="totalRows"
          @update:current-page="(p) => emit('updateCurrentPage', p)"
          @update:page-size="(s) => emit('updatePageSize', s)"
        />
      </div>
    </div>
  </div>
</template>

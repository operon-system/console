<script lang="ts" setup>
import type { OperonVxeGridExpose } from '@operon/common-ui';

import type { WorkerNodeRow } from './types';

import { ref } from 'vue';

import {
  OperonVxeFooterMetrics,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
} from '@operon/common-ui';

import { Button, ButtonGroup } from '@operon-core/shadcn-ui';

import { Save, Undo2 } from '@lucide/vue';

import { $t } from '#/locales';

import { useWorkerNodes } from './use-worker-nodes';

defineOptions({ name: 'WorkerNodes' });

const gridRef = ref<null | OperonVxeGridExpose<WorkerNodeRow>>(null);

const {
  bulkActions,
  clearAllFilters,
  clearFilterField,
  contextMenuEnabled,
  currentPage,
  density,
  dirtyCount,
  discardChanges,
  exportCsv,
  facetCounts,
  filterFields,
  gridOptions,
  hasCustomColumnOrder,
  hasExtraFilters,
  infiniteScroll,
  loadedCount,
  loading,
  loadingMore,
  maximized,
  onCellChange,
  onCheckboxChange,
  onEditClosed,
  onScrollBoundary,
  pageSize,
  refresh,
  reorderColumns,
  resetColumns,
  saveChanges,
  saving,
  searchQuery,
  selectedCount,
  selectedFilters,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useWorkerNodes(gridRef);
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5 md:p-6">
    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :maximized="maximized"
      :options="gridOptions"
      @checkbox-change="onCheckboxChange"
      @edit-closed="onEditClosed"
      @keydown-end="onCellChange"
      @scroll-boundary="onScrollBoundary"
    >
      <template #toolbar>
        <OperonVxeToolbar
          :bulk-actions="bulkActions"
          :bulk-label="$t('page.workerNodes.columns.actions')"
          :columns="toolbarColumns"
          :columns-customized="hasCustomColumnOrder"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :has-extra-filters="hasExtraFilters"
          :infinite-scroll="infiniteScroll"
          :loading="loading"
          :maximized="maximized"
          :on-export-csv="exportCsv"
          :on-refresh="refresh"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('page.workerNodes.placeholders.keyword')"
          :search-value="searchQuery"
          :selected-count="selectedCount"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('page.workerNodes.bulk.selected', { count: selectedCount })
          "
          @clear-all-filters="clearAllFilters"
          @clear-filter-field="clearFilterField"
          @reorder-columns="reorderColumns"
          @reset-columns="resetColumns"
          @toggle-column="toggleColumn"
          @toggle-column-fixed="toggleColumnFixed"
          @toggle-filter="toggleFilter"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        >
          <template #actions-extra>
            <ButtonGroup>
              <Button
                size="icon-sm"
                variant="outline"
                data-testid="worker-nodes-discard"
                class="text-muted-foreground hover:text-foreground"
                :aria-label="$t('page.workerNodes.actions.discard')"
                :title="$t('page.workerNodes.actions.discard')"
                :disabled="dirtyCount === 0 || saving"
                @click="discardChanges"
              >
                <Undo2 />
              </Button>

              <Button
                size="icon-sm"
                variant="outline"
                data-testid="worker-nodes-save"
                :class="
                  dirtyCount > 0
                    ? 'border-primary/50 text-primary hover:bg-primary/10 hover:text-primary relative'
                    : 'text-muted-foreground relative'
                "
                :aria-label="$t('page.workerNodes.actions.saveChanges')"
                :title="$t('page.workerNodes.actions.saveChanges')"
                :disabled="dirtyCount === 0 || saving"
                @click="saveChanges"
              >
                <Save />
                <span
                  v-if="dirtyCount > 0"
                  data-testid="worker-nodes-dirty-badge"
                  class="bg-primary text-primary-foreground pointer-events-none absolute -top-1.5 -right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-semibold tabular-nums"
                >
                  {{ dirtyCount }}
                </span>
              </Button>
            </ButtonGroup>
          </template>
        </OperonVxeToolbar>
      </template>

      <template #footer>
        <OperonVxeFooterMetrics
          :items="[
            {
              key: 'all',
              label: $t('page.dashboard.workerNodes'),
              value: totalRows,
            },
          ]"
          :loaded="loadedCount"
          :loading="loadingMore"
          :total="totalRows"
        />
      </template>

      <template #pagination>
        <OperonVxePagination
          v-if="!infiniteScroll"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[50, 200, 1000, 5000]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>
  </Page>
</template>

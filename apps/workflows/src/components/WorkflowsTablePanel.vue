<script lang="ts" setup>
import type { OperonVxeGridExpose, TableFilterOption } from '@operon/common-ui';
import type { WorkflowDefinitionDto } from '@operon/sdk';

import { computed, ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  TableFacetChecklist,
  TableRowActions,
  useOperonVxeTable,
} from '@operon/common-ui';

import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@operon-core/shadcn-ui';

import { Globe, Layers, Play } from '@lucide/vue';

import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';
import {
  createWorkflowRowActionGroups,
  createWorkflowsGridOptions,
  createWorkflowToggleColumns,
} from './workflows-columns';

defineOptions({ name: 'WorkflowsTablePanel' });

const emit = defineEmits<{
  openBuilder: [];
  runsQueued: [];
}>();

const store = useWorkflowsStore();
const selectedProfileIds = ref<string[]>([]);
const runningSlug = ref<null | string>(null);
const gridRef = ref<null | OperonVxeGridExpose<WorkflowDefinitionDto>>(null);

const profileOptions = computed<TableFilterOption[]>(() =>
  store.profiles.map((prof) => ({
    icon: Globe,
    label: `${prof.name} (${prof.status})`,
    value: prof.id,
  })),
);

function toggleProfile(id: string) {
  selectedProfileIds.value = selectedProfileIds.value.includes(id)
    ? selectedProfileIds.value.filter((x) => x !== id)
    : [...selectedProfileIds.value, id];
}

async function handleRunWorkflow(row: WorkflowDefinitionDto) {
  if (selectedProfileIds.value.length === 0) return;
  runningSlug.value = row.slug;
  try {
    const res = await store.runWorkflow(row.slug, selectedProfileIds.value);
    store.notify(
      'success',
      $t('workflows.queuedRunsToast', { count: res.runIds.length }),
    );
    emit('runsQueued');
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    runningSlug.value = null;
  }
}

async function handleDeleteWorkflow(row: WorkflowDefinitionDto) {
  try {
    await store.deleteWorkflow(row.id);
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

const fetchPage = createClientVxeFetcher<WorkflowDefinitionDto>({
  getSource: () => store.workflows,
  matchesKeyword: (wf, q) =>
    wf.name.toLowerCase().includes(q) || wf.slug.toLowerCase().includes(q),
});

const {
  clearAllFilters,
  currentPage,
  density,
  gridOptions,
  isFiltered,
  maximized,
  onSortChange,
  pageSize,
  reorderColumns,
  resetColumns,
  searchQuery,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  silentRefresh,
  toggleColumn,
  toggleColumnFixed,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<WorkflowDefinitionDto>({
  columns: createWorkflowToggleColumns(),
  createGridOptions: (ctx) => createWorkflowsGridOptions(ctx),
  defaultPageSize: 20,
  exportFilename: 'operon-workflows',
  fetchPage,
  gridRef,
  resolveRowActions: ({ row }) =>
    createWorkflowRowActionGroups(row, {
      canRun: () => selectedProfileIds.value.length > 0,
      onDelete: handleDeleteWorkflow,
      onRun: handleRunWorkflow,
    }),
  rowKey: 'id',
  storageKey: 'operon:workflows:table:vxe',
});

watch(
  () => store.workflows,
  () => {
    void silentRefresh();
  },
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :maximized="maximized"
      :options="gridOptions"
      @sort-change="onSortChange"
    >
      <template #toolbar>
        <OperonVxeToolbar
          :columns="toolbarColumns"
          :density="density"
          :has-extra-filters="false"
          :loading="store.loading"
          :maximized="maximized"
          :on-refresh="() => store.loadAll()"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('workflows.searchWorkflows')"
          :search-value="searchQuery"
          @clear-all-filters="clearAllFilters"
          @reorder-columns="reorderColumns"
          @reset-columns="resetColumns"
          @toggle-column="toggleColumn"
          @toggle-column-fixed="toggleColumnFixed"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        >
          <template #filters-extra>
            <Popover>
              <PopoverTrigger as-child>
                <Button class="h-8 text-xs" size="sm" variant="outline">
                  <Globe class="mr-1.5 size-3.5" />
                  {{
                    $t('workflows.targetProfilesBtn', {
                      count: selectedProfileIds.length,
                    })
                  }}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" class="w-64 p-0">
                <TableFacetChecklist
                  :options="profileOptions"
                  :placeholder="$t('workflows.searchProfiles')"
                  :selected-values="selectedProfileIds"
                  @clear="selectedProfileIds = []"
                  @toggle="toggleProfile"
                />
              </PopoverContent>
            </Popover>
          </template>
        </OperonVxeToolbar>
      </template>

      <template #name="{ row }">
        <div class="flex flex-col">
          <span class="font-medium">{{ row.name }}</span>
          <span
            v-if="row.description"
            class="text-muted-foreground truncate text-xs"
          >
            {{ row.description }}
          </span>
        </div>
      </template>

      <template #slug="{ row }">
        <span class="font-mono text-xs">{{ row.slug }}</span>
      </template>

      <template #stages="{ row }">
        <Badge variant="secondary">{{ row.pipeline.length }}</Badge>
      </template>

      <template #failClosed="{ row }">
        <Badge :variant="row.failClosed ? 'outline' : 'secondary'">
          {{ row.failClosed ? $t('workflows.failClosedYes') : '—' }}
        </Badge>
      </template>

      <template #updatedAt="{ row }">
        <span class="text-muted-foreground text-xs">
          {{ row.updatedAt }}
        </span>
      </template>

      <template #actions="{ row }">
        <div class="flex items-center justify-end gap-1" @click.stop>
          <Button
            :disabled="
              selectedProfileIds.length === 0 || runningSlug === row.slug
            "
            size="sm"
            variant="outline"
            @click="handleRunWorkflow(row)"
          >
            <Play class="mr-1 size-3.5" />
            {{ $t('workflows.runSelectedAction') }}
          </Button>
          <TableRowActions
            :groups="
              createWorkflowRowActionGroups(row, {
                canRun: () => selectedProfileIds.length > 0,
                onDelete: handleDeleteWorkflow,
                onRun: handleRunWorkflow,
              })
            "
          />
        </div>
      </template>

      <template #empty>
        <EmptyState
          :action-label="$t('workflows.newWorkflowAction')"
          :icon="Layers"
          :is-filtered="isFiltered"
          :title="$t('workflows.emptyWorkflows')"
          @action="emit('openBuilder')"
          @reset-filters="clearAllFilters"
        />
      </template>
      <template #pagination>
        <OperonVxePagination
          :current-page="currentPage"
          :page-size="pageSize"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>
  </div>
</template>

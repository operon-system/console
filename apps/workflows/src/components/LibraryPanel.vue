<script lang="ts" setup>
import type { OperonVxeGridExpose, TableFilterOption } from '@operon/common-ui';
import type { ActionBlockDto, WorkflowDefinitionDto } from '@operon/sdk';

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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@operon-core/shadcn-ui';

import {
  Globe,
  Layers,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from '@lucide/vue';

import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';
import {
  createActionBlocksGridOptions,
  createWorkflowRowActionGroups,
  createWorkflowsGridOptions,
  createWorkflowToggleColumns,
} from './workflows-columns';

defineOptions({ name: 'WorkflowLibraryPanel' });

const emit = defineEmits<{
  runsQueued: [];
}>();

const store = useWorkflowsStore();
const selectedProfileIds = ref<string[]>([]);
const runningSlug = ref<null | string>(null);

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

async function handlePromote(uniqueId: string, candVer: number) {
  try {
    await store.promoteHeal(uniqueId);
    store.notify(
      'success',
      $t('workflows.healPromotedToast', { id: uniqueId, ver: candVer }),
    );
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function handleRollback(uniqueId: string, activeVer: number) {
  try {
    await store.discardHeal(uniqueId);
    store.notify(
      'info',
      $t('workflows.healDiscardedToast', { id: uniqueId, ver: activeVer }),
    );
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

const workflowGridRef = ref<null | OperonVxeGridExpose<WorkflowDefinitionDto>>(
  null,
);
const blocksGridRef = ref<null | OperonVxeGridExpose<ActionBlockDto>>(null);

const fetchWorkflowsPage = createClientVxeFetcher<WorkflowDefinitionDto>({
  getSource: () => store.workflows,
  matchesKeyword: (wf, q) =>
    wf.name.toLowerCase().includes(q) || wf.slug.toLowerCase().includes(q),
});

const fetchBlocksPage = createClientVxeFetcher<ActionBlockDto>({
  getSource: () => store.blocks,
  matchesKeyword: (blk, q) =>
    blk.uniqueId.toLowerCase().includes(q) ||
    blk.name.toLowerCase().includes(q) ||
    blk.domainPattern.toLowerCase().includes(q),
});

const {
  clearAllFilters: clearWorkflowFilters,
  currentPage: wfCurrentPage,
  density: wfDensity,
  gridOptions: wfGridOptions,
  isFiltered: wfIsFiltered,
  maximized: wfMaximized,
  onSortChange: wfOnSortChange,
  pageSize: wfPageSize,
  reorderColumns: wfReorderColumns,
  resetColumns: wfResetColumns,
  searchQuery: wfSearchQuery,
  setCurrentPage: wfSetCurrentPage,
  setDensity: wfSetDensity,
  setPageSize: wfSetPageSize,
  setSearchQuery: wfSetSearchQuery,
  silentRefresh: wfSilentRefresh,
  toggleColumn: wfToggleColumn,
  toggleColumnFixed: wfToggleColumnFixed,
  toggleMaximize: wfToggleMaximize,
  toolbarColumns: wfToolbarColumns,
  totalRows: wfTotalRows,
} = useOperonVxeTable<WorkflowDefinitionDto>({
  columns: createWorkflowToggleColumns(),
  createGridOptions: (ctx) => createWorkflowsGridOptions(ctx),
  defaultPageSize: 10,
  exportFilename: 'operon-workflows',
  fetchPage: fetchWorkflowsPage,
  gridRef: workflowGridRef,
  resolveRowActions: ({ row }) =>
    createWorkflowRowActionGroups(row, {
      canRun: () => selectedProfileIds.value.length > 0,
      onDelete: handleDeleteWorkflow,
      onRun: handleRunWorkflow,
    }),
  rowKey: 'id',
  storageKey: 'operon:workflows:table:vxe',
});

const {
  currentPage: blkCurrentPage,
  gridOptions: blkGridOptions,
  onSortChange: blkOnSortChange,
  pageSize: blkPageSize,
  setCurrentPage: blkSetCurrentPage,
  setPageSize: blkSetPageSize,
  silentRefresh: blkSilentRefresh,
  totalRows: blkTotalRows,
} = useOperonVxeTable<ActionBlockDto>({
  columns: [
    { field: 'uniqueId', title: $t('workflows.colUniqueId') },
    { field: 'name', title: $t('workflows.colName') },
    { field: 'domainPattern', title: $t('workflows.colDomain') },
    { field: 'version', title: $t('workflows.colVersion') },
  ],
  createGridOptions: (ctx) => createActionBlocksGridOptions(ctx),
  defaultPageSize: 10,
  fetchPage: fetchBlocksPage,
  gridRef: blocksGridRef,
  rowKey: 'id',
  storageKey: 'operon:action-blocks:table:vxe',
});

watch(
  () => store.workflows,
  () => {
    void wfSilentRefresh();
  },
);

watch(
  () => store.blocks,
  () => {
    void blkSilentRefresh();
  },
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <Card class="border-border shadow-none">
      <CardHeader
        class="flex flex-row flex-wrap items-center justify-between gap-3"
      >
        <div>
          <CardTitle class="text-base">
            {{ $t('workflows.workflowsLibraryTitle') }}
          </CardTitle>
          <CardDescription>
            {{ $t('workflows.workflowsLibraryDesc') }}
          </CardDescription>
        </div>

        <Popover>
          <PopoverTrigger as-child>
            <Button size="sm" variant="outline">
              <Globe class="mr-1.5 size-3.5" />
              {{
                $t('workflows.targetProfilesBtn', {
                  count: selectedProfileIds.length,
                })
              }}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" class="w-64 p-0">
            <TableFacetChecklist
              :options="profileOptions"
              :placeholder="$t('workflows.searchProfiles')"
              :selected-values="selectedProfileIds"
              @clear="selectedProfileIds = []"
              @toggle="toggleProfile"
            />
          </PopoverContent>
        </Popover>
      </CardHeader>

      <CardContent class="flex flex-col gap-3">
        <OperonVxeGrid
          ref="workflowGridRef"
          :maximized="wfMaximized"
          :options="wfGridOptions"
          @sort-change="wfOnSortChange"
        >
          <template #toolbar>
            <OperonVxeToolbar
              :columns="wfToolbarColumns"
              :density="wfDensity"
              :has-extra-filters="false"
              :loading="store.loading"
              :maximized="wfMaximized"
              :on-refresh="() => store.loadAll()"
              :on-toggle-maximize="wfToggleMaximize"
              :search-placeholder="$t('workflows.searchWorkflows')"
              :search-value="wfSearchQuery"
              @clear-all-filters="clearWorkflowFilters"
              @reorder-columns="wfReorderColumns"
              @reset-columns="wfResetColumns"
              @toggle-column="wfToggleColumn"
              @toggle-column-fixed="wfToggleColumnFixed"
              @update:density="wfSetDensity"
              @update:search-value="wfSetSearchQuery"
            />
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
              :icon="Layers"
              :is-filtered="wfIsFiltered"
              :title="$t('workflows.emptyWorkflows')"
              @reset-filters="clearWorkflowFilters"
            />
          </template>
        </OperonVxeGrid>

        <OperonVxePagination
          :current-page="wfCurrentPage"
          :page-size="wfPageSize"
          :total="wfTotalRows"
          @update:current-page="wfSetCurrentPage"
          @update:page-size="wfSetPageSize"
        />
      </CardContent>
    </Card>

    <Card class="border-border shadow-none">
      <CardHeader>
        <CardTitle class="text-base">
          {{ $t('workflows.blocksLibraryTitle') }}
        </CardTitle>
        <CardDescription>
          {{ $t('workflows.blocksLibraryDesc') }}
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-3">
        <OperonVxeGrid
          ref="blocksGridRef"
          :options="blkGridOptions"
          @sort-change="blkOnSortChange"
        >
          <template #uniqueId="{ row }">
            <div class="flex items-center gap-1.5">
              <span class="font-mono text-xs font-semibold">
                {{ row.uniqueId }}
              </span>
              <Badge v-if="row.isSensitive" variant="destructive">
                <ShieldAlert class="mr-1 size-3" />
                {{ $t('workflows.sensitiveTag') }}
              </Badge>
            </div>
          </template>

          <template #version="{ row }">
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">
                {{ $t('workflows.versionBadge', { ver: row.activeVersion }) }}
              </Badge>
              <template v-if="row.candidateVersion && row.candidateSteps">
                <Badge
                  class="border-amber-500/40 bg-amber-500/10 text-amber-500"
                  variant="outline"
                >
                  <Sparkles class="mr-1 size-3" />
                  v{{ row.candidateVersion }}
                </Badge>
                <Button
                  size="sm"
                  @click="handlePromote(row.id, row.candidateVersion)"
                >
                  {{ $t('workflows.promoteV2', { ver: row.candidateVersion }) }}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  @click="handleRollback(row.id, row.activeVersion)"
                >
                  <RotateCcw class="mr-1 size-3" />
                  {{ $t('workflows.rollbackV1', { ver: row.activeVersion }) }}
                </Button>
              </template>
            </div>
          </template>

          <template #actions="{ row }">
            <Button
              size="sm"
              variant="ghost"
              @click="store.deleteActionBlock(row.id)"
            >
              <Trash2 class="size-3.5" />
            </Button>
          </template>

          <template #empty>
            <EmptyState :icon="Layers" :title="$t('workflows.emptyBlocks')" />
          </template>
        </OperonVxeGrid>

        <OperonVxePagination
          :current-page="blkCurrentPage"
          :page-size="blkPageSize"
          :total="blkTotalRows"
          @update:current-page="blkSetCurrentPage"
          @update:page-size="blkSetPageSize"
        />
      </CardContent>
    </Card>
  </div>
</template>

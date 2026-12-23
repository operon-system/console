<script lang="ts" setup>
import type { OperonVxeGridExpose } from '@operon/common-ui';
import type { ActionBlockDto } from '@operon/sdk';

import { ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useOperonVxeTable,
} from '@operon/common-ui';

import { Badge, Button } from '@operon-core/shadcn-ui';

import { Layers, RotateCcw, ShieldAlert, Sparkles, Trash2 } from '@lucide/vue';

import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';
import {
  createActionBlocksGridOptions,
  createActionBlockToggleColumns,
} from './workflows-columns';

defineOptions({ name: 'BlocksTablePanel' });

const emit = defineEmits<{
  openBuilder: [];
}>();

const store = useWorkflowsStore();
const gridRef = ref<null | OperonVxeGridExpose<ActionBlockDto>>(null);

const fetchPage = createClientVxeFetcher<ActionBlockDto>({
  getSource: () => store.blocks,
  matchesKeyword: (blk, q) =>
    blk.uniqueId.toLowerCase().includes(q) ||
    blk.name.toLowerCase().includes(q) ||
    blk.domainPattern.toLowerCase().includes(q),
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
} = useOperonVxeTable<ActionBlockDto>({
  columns: createActionBlockToggleColumns(),
  createGridOptions: (ctx) => createActionBlocksGridOptions(ctx),
  defaultPageSize: 20,
  exportFilename: 'operon-action-blocks',
  fetchPage,
  gridRef,
  rowKey: 'id',
  storageKey: 'operon:action-blocks:table:vxe',
});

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

function formatScoreBadge(row: ActionBlockDto) {
  const runs = row.runCount ?? 0;
  const passed = row.passCount ?? 0;
  if (runs <= 0) {
    return { label: '—', pct: null };
  }
  const pct = Math.round((passed / runs) * 100);
  return { label: `${passed}/${runs} · ${pct}%`, pct };
}

watch(
  () => store.blocks,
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
          :search-placeholder="$t('workflows.searchBlocks')"
          :search-value="searchQuery"
          @clear-all-filters="clearAllFilters"
          @reorder-columns="reorderColumns"
          @reset-columns="resetColumns"
          @toggle-column="toggleColumn"
          @toggle-column-fixed="toggleColumnFixed"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        />
      </template>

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

      <template #score="{ row }">
        <Badge
          :variant="
            formatScoreBadge(row).pct === null
              ? 'secondary'
              : (formatScoreBadge(row).pct ?? 0) >= 80
                ? 'outline'
                : 'destructive'
          "
          class="font-mono text-[11px]"
        >
          {{ formatScoreBadge(row).label }}
        </Badge>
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
        <EmptyState
          :action-label="$t('workflows.newWorkflowAction')"
          :icon="Layers"
          :is-filtered="isFiltered"
          :title="$t('workflows.emptyBlocks')"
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

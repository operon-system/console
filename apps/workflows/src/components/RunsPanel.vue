<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';
import type { AutomationRunDto } from '@operon/sdk';

import { ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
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
} from '@operon-core/shadcn-ui';

import { Activity, CheckCircle2, ShieldAlert, XCircle } from '@lucide/vue';

import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';
import {
  createRunsGridOptions,
  createRunToggleColumns,
} from './workflows-columns';

defineOptions({ name: 'WorkflowRunsPanel' });

const store = useWorkflowsStore();
const busyGateRunId = ref<null | string>(null);
const gridRef = ref<null | OperonVxeGridExpose<AutomationRunDto>>(null);

function statusVariant(status: string) {
  switch (status) {
    case 'awaiting_approval': {
      return 'destructive';
    }
    case 'completed': {
      return 'default';
    }
    case 'failed': {
      return 'destructive';
    }
    default: {
      return 'secondary';
    }
  }
}

const fetchPage = createClientVxeFetcher<AutomationRunDto>({
  getSource: () => store.runs,
  matchesKeyword: (run, q) =>
    run.name.toLowerCase().includes(q) ||
    run.id.toLowerCase().includes(q) ||
    run.status.toLowerCase().includes(q),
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
} = useOperonVxeTable<AutomationRunDto>({
  columns: createRunToggleColumns(),
  createGridOptions: (ctx) => createRunsGridOptions(ctx),
  defaultPageSize: 20,
  exportFilename: 'operon-workflow-runs',
  fetchPage,
  gridRef,
  rowKey: 'id',
  storageKey: 'operon:workflow-runs:table:vxe',
});

async function handleCellClick(
  params: VxeTableDefines.CellClickEventParams<AutomationRunDto>,
) {
  try {
    await store.inspectRun(params.row.id);
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function handleGateDecision(runId: string, decision: 'allow' | 'block') {
  busyGateRunId.value = runId;
  try {
    await store.approveRun(runId, decision);
    store.notify(
      decision === 'allow' ? 'success' : 'warning',
      decision === 'allow'
        ? $t('workflows.gateAllowedToast', { id: runId })
        : $t('workflows.gateBlockedToast', { id: runId }),
    );
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    busyGateRunId.value = null;
  }
}

watch(
  () => store.runs,
  () => {
    void silentRefresh();
  },
);
</script>

<template>
  <div class="grid min-h-0 flex-1 gap-4 overflow-hidden lg:grid-cols-12">
    <div class="flex min-h-0 flex-col overflow-hidden lg:col-span-7">
      <OperonVxeGrid
        ref="gridRef"
        class="min-h-0 flex-1"
        :maximized="maximized"
        :options="gridOptions"
        @cell-click="handleCellClick"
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
            :search-placeholder="$t('workflows.searchRuns')"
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

        <template #name="{ row }">
          <div class="flex flex-col">
            <span class="font-medium">{{ row.name }}</span>
            <span class="text-muted-foreground font-mono text-xs">
              {{ row.id }}
            </span>
          </div>
        </template>

        <template #status="{ row }">
          <Badge :variant="statusVariant(row.status)">
            {{ row.status }}
          </Badge>
        </template>

        <template #browserId="{ row }">
          <span class="font-mono text-xs">{{ row.browserId || '—' }}</span>
        </template>

        <template #updatedAt="{ row }">
          <span class="text-muted-foreground text-xs">
            {{ row.updatedAt }}
          </span>
        </template>

        <template #empty>
          <EmptyState
            :icon="Activity"
            :is-filtered="isFiltered"
            :title="$t('workflows.emptyRuns')"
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

    <div class="flex min-h-0 flex-col gap-3 overflow-hidden lg:col-span-5">
      <Card
        v-if="
          store.selectedRun?.status === 'awaiting_approval' &&
          store.selectedRun?.pendingGate
        "
        class="border-destructive/40 bg-destructive/5 shrink-0 shadow-none"
      >
        <CardHeader class="pb-2">
          <div class="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldAlert class="text-destructive size-4" />
            {{ $t('workflows.pendingGateTitle') }}
          </div>
          <CardDescription>
            {{ store.selectedRun.pendingGate.stepLabel }} ·
            <span class="font-mono">
              {{ store.selectedRun.pendingGate.targetPreview }}
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent class="flex gap-2">
          <Button
            :disabled="busyGateRunId === store.selectedRun.id"
            size="sm"
            @click="handleGateDecision(store.selectedRun.id, 'allow')"
          >
            <CheckCircle2 class="mr-1 size-3.5" />
            {{ $t('workflows.allowOnce') }}
          </Button>
          <Button
            :disabled="busyGateRunId === store.selectedRun.id"
            size="sm"
            variant="destructive"
            @click="handleGateDecision(store.selectedRun.id, 'block')"
          >
            <XCircle class="mr-1 size-3.5" />
            {{ $t('workflows.blockRun') }}
          </Button>
        </CardContent>
      </Card>

      <Card
        class="border-border flex min-h-0 flex-1 flex-col overflow-hidden shadow-none"
      >
        <CardHeader class="shrink-0">
          <CardTitle class="text-base">
            {{ $t('workflows.logsTitle') }}
          </CardTitle>
          <CardDescription>
            {{ store.selectedRun?.id || $t('workflows.selectRunHint') }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          <p
            v-if="
              !store.selectedRun?.logs || store.selectedRun.logs.length === 0
            "
            class="text-muted-foreground text-sm"
          >
            {{ $t('workflows.noLogs') }}
          </p>
          <div
            v-for="entry in store.selectedRun?.logs ?? []"
            :key="entry.id"
            class="border-border bg-muted/20 rounded border px-2.5 py-1.5 font-mono text-xs"
          >
            [{{ entry.logType }}] {{ entry.message }}
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>

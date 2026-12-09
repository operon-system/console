<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';

import type { WorkspaceRowCallbacks } from '../components/workspaces-columns';
import type { WorkspaceRecord } from '../stores/workspaces';

import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import {
  createClientVxeFetcher,
  downloadCsv,
  EmptyState,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  Page,
  useAsyncAction,
  useClipboard,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  Skeleton,
} from '@operon-core/shadcn-ui';

import {
  Building2,
  Check,
  Copy,
  Download,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
} from '@lucide/vue';

import WorkspaceDeleteDialog from '../components/workspace-delete-dialog.vue';
import WorkspaceFormSheet from '../components/workspace-form-sheet.vue';
import {
  createWorkspaceFilterFields,
  createWorkspaceRowActionGroups,
  createWorkspacesGridOptions,
  createWorkspaceToggleColumns,
  WORKSPACE_CSV_COLUMNS,
  WORKSPACE_STATUS_MAP,
} from '../components/workspaces-columns';
import WorkspacesTableMetrics from '../components/workspaces-table-metrics.vue';
import WorkspacesTableRowActions from '../components/workspaces-table-row-actions.vue';
import { $t } from '../locales';
import { useWorkspacesStore } from '../stores/workspaces';

defineOptions({ name: 'WorkspacesStarterView' });

const router = useRouter();
const workspacesStore = useWorkspacesStore();
const kernel = useKernel();
const { copiedField: copiedId, copyToClipboard } = useClipboard();
const { execute } = useAsyncAction();

const formOpen = ref(false);
const editingTarget = ref<null | WorkspaceRecord>(null);
const deleteOpen = ref(false);
const deletingTarget = ref<null | WorkspaceRecord>(null);
const bulkDeleteOpen = ref(false);
const bulkDeleting = ref(false);

onMounted(() => {
  void workspacesStore.fetchWorkspaces();
});

const workspaceStats = computed(() => {
  const list = workspacesStore.workspaces;
  let active = 0;
  let inactive = 0;
  for (const item of list) {
    if (item.status === 'active') {
      active += 1;
    } else {
      inactive += 1;
    }
  }
  return {
    active,
    inactive,
    total: list.length,
  };
});

function openCreateModal() {
  editingTarget.value = null;
  formOpen.value = true;
}

function openEditModal(workspace: WorkspaceRecord) {
  if (workspace.isDefault) return;
  editingTarget.value = workspace;
  formOpen.value = true;
}

function openDeleteModal(workspace: WorkspaceRecord) {
  deletingTarget.value = workspace;
  deleteOpen.value = true;
}

async function copyWorkspaceId(workspace: WorkspaceRecord) {
  await copyToClipboard(workspace.id, workspace.id);
}

function handleSwitchWorkspace(workspace: WorkspaceRecord) {
  workspacesStore.setActiveWorkspace(workspace.id);
}

function navigateToDetail(workspace: WorkspaceRecord) {
  void router.push({ name: 'WorkspaceDetail', params: { id: workspace.id } });
}

function handleExportCsv(rows: WorkspaceRecord[]) {
  downloadCsv({
    columns: WORKSPACE_CSV_COLUMNS,
    filename: 'operon-workspaces.csv',
    rows,
  });
  void kernel.notifications?.push?.({
    channels: ['in-app'],
    link: '/workspaces',
    severity: 'success',
    title: $t('workspaces.export_done', { count: rows.length }),
  });
}

function formatUpdatedDate(raw: string): string {
  if (!raw) return '-';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString();
}

const rowActions: WorkspaceRowCallbacks = {
  onActivate: handleSwitchWorkspace,
  onCopyId: copyWorkspaceId,
  onDelete: openDeleteModal,
  onDetail: navigateToDetail,
  onEdit: openEditModal,
};

const gridRef = ref<null | OperonVxeGridExpose<WorkspaceRecord>>(null);
const filterFields = computed(() => createWorkspaceFilterFields());
const toggleColumns = createWorkspaceToggleColumns();

const fetchPage = createClientVxeFetcher<WorkspaceRecord>({
  facetExtractors: {
    status: (w) => w.status,
  },
  getSource: () => workspacesStore.workspaces,
  matchesKeyword: (w, q) =>
    w.name.toLowerCase().includes(q) ||
    w.slug.toLowerCase().includes(q) ||
    w.id.toLowerCase().includes(q),
});

const {
  applyFacetPreset,
  bulkActions,
  clearAllFilters,
  clearFilterField,
  clearSelection,
  contextMenuEnabled,
  currentPage,
  density,
  facetCounts,
  gridOptions,
  hasCustomColumnOrder,
  hasExtraFilters,
  infiniteScroll,
  isFiltered,
  loadedCount,
  loadingMore,
  maximized,
  onCheckboxChange,
  onScrollBoundary,
  onSortChange,
  pageSize,
  reorderColumns,
  resetColumns,
  searchQuery,
  selectedFilters,
  selectedRows,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  silentRefresh,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<WorkspaceRecord>({
  bulkActions: ({ selectedRows: picked }) => [
    {
      id: 'workspace-export',
      items: [
        {
          icon: Download,
          id: 'export-csv',
          label: 'CSV',
          onSelect: () => handleExportCsv(picked),
        },
      ],
    },
    {
      id: 'workspace-danger',
      items: [
        {
          destructive: true,
          disabled: picked.every((w) => w.isDefault),
          icon: Trash2,
          id: 'delete',
          label: $t('workspaces.bulk_delete_btn'),
          onSelect: () => {
            bulkDeleteOpen.value = true;
          },
        },
      ],
    },
  ],
  columns: toggleColumns,
  createGridOptions: (ctx) => createWorkspacesGridOptions(ctx),
  exportFilename: 'operon-workspaces',
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createWorkspaceRowActionGroups(
      row,
      workspacesStore.activeWorkspaceId || '',
      rowActions,
    ),
  rowKey: 'id',
  storageKey: 'operon:workspaces:table:vxe',
});

watch(
  () => [workspacesStore.workspaces, workspacesStore.activeWorkspaceId],
  () => {
    void silentRefresh();
  },
);

const deletableSelected = computed(() =>
  selectedRows.value.filter((w) => !w.isDefault),
);

async function confirmBulkDelete() {
  if (deletableSelected.value.length === 0) return;
  bulkDeleting.value = true;
  try {
    const targets = [...deletableSelected.value];
    const result = await execute(
      async () => {
        for (const item of targets) {
          await workspacesStore.deleteWorkspace(item.id);
        }
        return targets.length;
      },
      {
        errorFallback: $t('workspaces.workspace_delete_failed'),
        success: (count) => $t('workspaces.bulk_delete_done', { count }),
        tracking: { action: 'confirmBulkDelete', view: 'Workspaces' },
      },
    );
    if (result.ok) {
      bulkDeleteOpen.value = false;
      clearSelection();
    }
  } finally {
    bulkDeleting.value = false;
  }
}

function handleCellClick(
  params: VxeTableDefines.CellClickEventParams<WorkspaceRecord>,
) {
  if (
    params.column?.type === 'checkbox' ||
    params.column?.field === 'actions'
  ) {
    return;
  }
  const target = params.$event?.target as HTMLElement | null | undefined;
  if (target?.closest('button, a, [role="button"], .vxe-cell--checkbox')) {
    return;
  }
  navigateToDetail(params.row);
}
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5">
    <template #header-left>
      <Badge
        v-if="workspacesStore.activeWorkspace"
        variant="secondary"
        class="hidden gap-1.5 text-ui-caption sm:inline-flex"
      >
        <Shield class="text-primary size-3" />
        <span>{{ workspacesStore.activeWorkspace.name }}</span>
      </Badge>
    </template>

    <template #header-right>
      <Button
        variant="outline"
        size="sm"
        class="h-8 shadow-none"
        :disabled="workspacesStore.isLoading"
        @click="workspacesStore.fetchWorkspaces(true)"
      >
        <RefreshCw
          data-icon="inline-start"
          :class="{ 'animate-spin': workspacesStore.isLoading }"
        />
        <span>{{ $t('common.refresh') }}</span>
      </Button>
      <Button size="sm" class="h-8 shadow-2xs" @click="openCreateModal">
        <Plus data-icon="inline-start" />
        <span>{{ $t('common.create') }}</span>
      </Button>
    </template>

    <div
      v-if="
        workspacesStore.isLoading && workspacesStore.workspaces.length === 0
      "
      class="flex flex-col gap-4"
    >
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card v-for="idx in 4" :key="idx" class="border-border p-4">
          <Skeleton class="h-3.5 w-24" />
          <Skeleton class="mt-2 h-6 w-12" />
        </Card>
      </div>
      <Card class="border-border p-4">
        <Skeleton v-for="idx in 4" :key="idx" class="mb-3 h-10 w-full" />
      </Card>
    </div>

    <OperonVxeGrid
      v-else
      ref="gridRef"
      class="min-h-0 flex-1"
      :maximized="maximized"
      :options="gridOptions"
      @cell-click="handleCellClick"
      @checkbox-change="onCheckboxChange"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #toolbar>
        <OperonVxeToolbar
          :bulk-actions="bulkActions"
          :bulk-label="$t('common.actions')"
          :columns="toolbarColumns"
          :columns-customized="hasCustomColumnOrder"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :has-extra-filters="hasExtraFilters"
          :infinite-scroll="infiniteScroll"
          :loading="workspacesStore.isLoading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-export-csv="() => handleExportCsv(workspacesStore.workspaces)"
          :on-refresh="() => workspacesStore.fetchWorkspaces(true)"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :search-placeholder="$t('workspaces.search_placeholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('workspaces.selected_count', { count: selectedRows.length })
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
        />
      </template>

      <template #name="{ row }">
        <div class="flex items-center gap-2">
          <div
            class="flex size-7 shrink-0 items-center justify-center rounded-md border"
            :class="
              row.id === workspacesStore.activeWorkspaceId
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-border/60 bg-muted/40 text-muted-foreground'
            "
          >
            <Building2 class="size-3.5" />
          </div>
          <span class="text-foreground truncate text-sm font-medium">
            {{ row.name }}
          </span>
        </div>
      </template>

      <template #slug="{ row }">
        <code
          class="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono text-xs"
        >
          {{ row.slug }}
        </code>
      </template>

      <template #status="{ row }">
        <Badge
          :variant="
            WORKSPACE_STATUS_MAP.get(row.status)?.badgeVariant ?? 'outline'
          "
          class="gap-1 text-xs font-normal capitalize"
        >
          <component
            :is="WORKSPACE_STATUS_MAP.get(row.status)?.icon"
            v-if="WORKSPACE_STATUS_MAP.get(row.status)?.icon"
            class="size-3"
          />
          <span>
            {{
              WORKSPACE_STATUS_MAP.get(row.status)?.labelKey
                ? $t(WORKSPACE_STATUS_MAP.get(row.status)?.labelKey ?? '')
                : row.status
            }}
          </span>
        </Badge>
      </template>

      <template #id="{ row }">
        <div class="flex items-center" @click.stop>
          <button
            type="button"
            :title="$t('workspaces.copy_workspace_id')"
            class="group/id text-muted-foreground hover:bg-muted hover:text-foreground inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-xs tabular-nums transition-colors"
            @click="copyWorkspaceId(row)"
          >
            <span class="max-w-[140px] truncate">{{ row.id }}</span>
            <Check v-if="copiedId === row.id" class="text-success size-3" />
            <Copy
              v-else
              class="size-3 opacity-0 transition-opacity group-hover/id:opacity-70"
            />
          </button>
        </div>
      </template>

      <template #updatedAt="{ row }">
        <span
          class="text-muted-foreground text-xs whitespace-nowrap tabular-nums"
        >
          {{ formatUpdatedDate(row.updatedAt) }}
        </span>
      </template>

      <template #actions="{ row }">
        <div class="flex justify-end" @click.stop>
          <WorkspacesTableRowActions
            :actions="rowActions"
            :active-workspace-id="workspacesStore.activeWorkspaceId || ''"
            :workspace="row"
          />
        </div>
      </template>

      <template #empty>
        <EmptyState
          class="min-h-[200px]"
          :description="
            isFiltered
              ? $t('workspaces.empty_filter_desc')
              : $t('workspaces.empty_all_desc')
          "
          :icon="Building2"
          icon-class="size-5"
          :title="$t('common.noMatchingRecords')"
        />
      </template>

      <template #footer>
        <WorkspacesTableMetrics
          :active-workspace-name="workspacesStore.activeWorkspace?.name ?? ''"
          :active-workspace-slug="workspacesStore.activeWorkspace?.slug ?? ''"
          :loaded="loadedCount"
          :loading="loadingMore"
          :selected-filters="selectedFilters"
          :stats="workspaceStats"
          :total="totalRows"
          @apply-preset="applyFacetPreset"
        />
      </template>

      <template #pagination>
        <OperonVxePagination
          v-if="!infiniteScroll"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>

    <WorkspaceFormSheet v-model:open="formOpen" :target="editingTarget" />

    <WorkspaceDeleteDialog v-model:open="deleteOpen" :target="deletingTarget" />

    <AlertDialog
      :open="bulkDeleteOpen"
      @update:open="
        (open: boolean) => {
          if (!bulkDeleting) bulkDeleteOpen = open;
        }
      "
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ $t('workspaces.bulk_delete_confirm_title') }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{
              $t('workspaces.bulk_delete_confirm_desc', {
                count: deletableSelected.length,
              })
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="bulkDeleting">
            {{ $t('common.cancel') }}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            :disabled="bulkDeleting"
            @click.prevent="confirmBulkDelete"
          >
            {{ $t('common.delete') }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Page>
</template>

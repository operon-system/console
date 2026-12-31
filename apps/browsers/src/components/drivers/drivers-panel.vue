<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeTableDefines } from '@operon/common-ui';

import type { DriverReleaseItem } from '../../api/browsers';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  isInteractiveVxeCellTarget,
  OperonVxeCard,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  SchemaSheet,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useGatewayHeartbeat, useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  CardDescription,
  CardTitle,
  Spinner,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check, Cpu, Download, SearchX, Trash2 } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowserDriversStore } from '../../stores/browser-drivers';
import { useBrowserEventsStore } from '../../stores/browser-events';
import { useBrowsersStore } from '../../stores/browsers';
import {
  createDriverFilterFields,
  createDriverRowActionGroups,
  createDriversGridOptions,
  createDriverToggleColumns,
  formatProgressLabel,
  isActiveProgressStage,
  releaseStatusVariant,
} from './columns';
import { createDriverDetailSchema } from './driver-detail-schema';
import DriversTableMetrics from './drivers-table-metrics.vue';
import DriversTableRowActions from './drivers-table-row-actions.vue';

defineOptions({ name: 'BrowsersDriversPanel' });

const props = withDefaults(
  defineProps<{
    embedded?: boolean;
  }>(),
  {
    embedded: false,
  },
);

const kernel = useKernel();
const browsersStore = useBrowsersStore();
const driversStore = useBrowserDriversStore();
const eventsStore = useBrowserEventsStore();
const gateway = useGatewayHeartbeat({ intervalMs: 5000 });

const busyVersion = ref<null | string>(null);
const inspectedVersion = ref<null | string>(null);
const detailOpen = ref(false);
const detailMounted = ref(false);
watch(
  detailOpen,
  (isOpen) => {
    if (isOpen) detailMounted.value = true;
  },
  { flush: 'sync' },
);
const hasRunningSessions = computed(() => browsersStore.stats.running > 0);
const inspectedDriver = computed(
  () =>
    driversStore.drivers.find((d) => d.version === inspectedVersion.value) ??
    null,
);

function openDriverDetail(driver: { version: string }) {
  inspectedVersion.value = driver.version;
  detailOpen.value = true;
}

function notifyError(title: string, error: unknown) {
  const msg =
    error instanceof Error
      ? error.message
      : $t('browsers.browser_action_failed');
  driversStore.pushDriverNotification('error', title, msg);
  return msg;
}

async function refreshAll() {
  try {
    await driversStore.fetchDrivers();
  } catch (error) {
    notifyError($t('browsers.drivers_title'), error);
  }
}

async function handleInstall(version: string) {
  try {
    eventsStore.subscribeEvents();
    await driversStore.installDriver(version);
  } catch (error) {
    const msg = notifyError(
      $t('browsers.driver_download_failed', { version }),
      error,
    );
    driversStore.driverProgress[version] = {
      error: msg,
      percent: 0,
      stage: 'error',
    };
  }
}

async function handleSelect(version: string) {
  busyVersion.value = version;
  try {
    await driversStore.useDriver(version);
    kernel.events.notify(
      'success',
      $t('browsers.driver_selected_msg', { version }),
    );
  } catch (error) {
    notifyError($t('browsers.drivers_title'), error);
  } finally {
    busyVersion.value = null;
  }
}

async function handleUninstall(version: string) {
  busyVersion.value = version;
  try {
    await driversStore.uninstallDriver(version);
    kernel.events.notify(
      'success',
      $t('browsers.driver_uninstalled_msg', { version }),
    );
  } catch (error) {
    notifyError($t('browsers.drivers_title'), error);
  } finally {
    busyVersion.value = null;
  }
}

const rowActions = {
  onInstall: handleInstall,
  onSelect: handleSelect,
  onUninstall: handleUninstall,
};

const detailSchema = createDriverDetailSchema({
  getProgress: (version) => driversStore.driverProgress[version],
  hasRunningSessions: () => hasRunningSessions.value,
  isBusy: (version) => busyVersion.value === version,
  onCopy: () => kernel.events.notify('success', $t('common.copied')),
  ...rowActions,
});

const gridRef = ref<null | OperonVxeGridExpose<DriverReleaseItem>>(null);
const filterFields = computed(() =>
  createDriverFilterFields(driversStore.drivers),
);
const toggleColumns = computed(() => createDriverToggleColumns());

const fetchPage = createClientVxeFetcher<DriverReleaseItem>({
  facetExtractors: {
    channel: (d) => d.channel,
    installed: (d) => (d.installed ? 'installed' : 'available'),
    status: (d) => d.status,
  },
  getSource: () => driversStore.drivers,
  matchesKeyword: (d, q) =>
    d.version.toLowerCase().includes(q) ||
    d.tag.toLowerCase().includes(q) ||
    d.channel.toLowerCase().includes(q) ||
    d.status.toLowerCase().includes(q) ||
    d.notes.toLowerCase().includes(q),
  sortExtractors: {
    installed: (d) => {
      if (d.isActive) return 2;
      return d.installed ? 1 : 0;
    },
    sizeMb: (d) => d.sizeMb ?? 0,
  },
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
  infiniteScroll,
  isRowSelected,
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
  setViewMode,
  silentRefresh,
  toggleColumn,
  toggleColumnFixed,
  toggleContextMenu,
  toggleFilter,
  toggleInfiniteScroll,
  toggleMaximize,
  toggleRowSelection,
  toolbarColumns,
  totalRows,
} = useOperonVxeTable<DriverReleaseItem>({
  bulkActions: ({ selectedRows: picked }) => {
    const installable = picked.filter((d) => !d.installed);
    const uninstallable = picked.filter((d) => d.installed && !d.isActive);
    return [
      {
        id: 'driver-bulk',
        items: [
          ...(installable.length > 0
            ? [
                {
                  icon: Download,
                  id: 'install',
                  label: `${$t('browsers.driver_install_btn')} (${installable.length})`,
                  onSelect: () => {
                    void Promise.allSettled(
                      installable.map((d) => handleInstall(d.version)),
                    ).then(() => clearSelection());
                  },
                },
              ]
            : []),
          ...(uninstallable.length > 0
            ? [
                {
                  destructive: true,
                  icon: Trash2,
                  id: 'uninstall',
                  label: `${$t('browsers.driver_uninstall_btn')} (${uninstallable.length})`,
                  onSelect: () => {
                    void Promise.allSettled(
                      uninstallable.map((d) => handleUninstall(d.version)),
                    ).then(() => clearSelection());
                  },
                },
              ]
            : []),
        ],
      },
    ];
  },
  columns: toggleColumns,
  createGridOptions: (ctx) => createDriversGridOptions(ctx),
  defaultPageSize: 1000,
  fetchPage,
  filterFields,
  gridRef,
  resolveRowActions: ({ row }) =>
    createDriverRowActionGroups(row, rowActions, {
      busy: busyVersion.value === row.version,
      hasRunningSessions: hasRunningSessions.value,
      installing: isActiveProgressStage(
        driversStore.driverProgress[row.version]?.stage,
      ),
    }),
  rowKey: 'version',
  storageKey: 'operon:drivers:table:vxe',
});

watch(
  () => driversStore.drivers,
  () => {
    void silentRefresh();
  },
);

function handleCellDblclick(
  params: VxeTableDefines.CellDblclickEventParams<DriverReleaseItem>,
) {
  if (isInteractiveVxeCellTarget(params)) {
    return;
  }
  openDriverDetail(params.row);
}

onMounted(() => {
  eventsStore.subscribeEvents();
  if (driversStore.drivers.length === 0) {
    void driversStore.fetchDrivers().catch(() => {});
  }
});

onBeforeUnmount(() => {
  if (!props.embedded) {
    eventsStore.unsubscribeEvents();
  }
});

watch(
  () => gateway.isHealthy.value,
  (healthy, wasHealthy) => {
    if (healthy && wasHealthy === false) {
      eventsStore.subscribeEvents();
      void driversStore.fetchDrivers().catch(() => {});
    }
  },
);
</script>

<template>
  <div
    :class="
      cn(
        'flex min-h-0 flex-1 flex-col gap-3 overflow-hidden',
        !embedded && 'h-full p-3 sm:p-5',
      )
    "
  >
    <div
      v-if="!embedded"
      class="flex flex-wrap items-center justify-between gap-2"
    >
      <div class="flex flex-wrap items-center gap-2">
        <Cpu class="text-primary size-4" />
        <h2 class="text-base font-semibold tracking-tight">
          {{ $t('browsers.drivers_title') }}
        </h2>
      </div>
    </div>

    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :initial-loading="driversStore.initialLoading"
      :is-row-selected="isRowSelected"
      :maximized="maximized"
      :on-toggle-row-selection="toggleRowSelection"
      :options="gridOptions"
      @cell-dblclick="handleCellDblclick"
      @checkbox-change="onCheckboxChange"
      @scroll-boundary="onScrollBoundary"
      @sort-change="onSortChange"
    >
      <template #toolbar="{ viewMode: currentViewMode }">
        <OperonVxeToolbar
          :bulk-actions="bulkActions"
          :bulk-label="$t('common.actions')"
          :columns="toolbarColumns"
          :columns-customized="hasCustomColumnOrder"
          :context-menu-enabled="contextMenuEnabled"
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :infinite-scroll="infiniteScroll"
          :loading="driversStore.driversLoading && !driversStore.initialLoading"
          :maximized="maximized"
          :on-clear-selection="clearSelection"
          :on-refresh="refreshAll"
          :on-toggle-context-menu="toggleContextMenu"
          :on-toggle-infinite-scroll="toggleInfiniteScroll"
          :on-toggle-maximize="toggleMaximize"
          :on-update-view-mode="setViewMode"
          :search-placeholder="$t('browsers.drivers_filter_placeholder')"
          :search-value="searchQuery"
          :selected-count="selectedRows.length"
          :selected-filters="selectedFilters"
          :selected-label="
            $t('common.table.selectedCount', { count: selectedRows.length })
          "
          :view-mode="currentViewMode"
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

      <template #card-item="{ row: item, selected, toggleSelect }">
        <OperonVxeCard
          interactive
          :on-toggle-select="toggleSelect"
          :select-label="`v${item.version}`"
          :selected="selected"
          @click="openDriverDetail(item)"
        >
          <template #header>
            <div class="flex min-w-0 items-center gap-2.5">
              <div
                class="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg"
              >
                <Cpu class="size-4" />
              </div>
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <CardTitle class="truncate font-mono text-sm font-semibold">
                  v{{ item.version }}
                </CardTitle>
                <CardDescription v-if="item.notes" class="line-clamp-2 text-xs">
                  {{ item.notes }}
                </CardDescription>
              </div>
            </div>
          </template>

          <template #content>
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" class="uppercase">
                {{ item.channel }}
              </Badge>
              <Badge :variant="releaseStatusVariant(item.status)">
                {{ item.status }}
              </Badge>
              <Badge
                v-if="
                  driversStore.driverProgress[item.version] &&
                  isActiveProgressStage(
                    driversStore.driverProgress[item.version]?.stage,
                  )
                "
                variant="secondary"
                class="gap-1 tabular-nums"
              >
                <Spinner class="size-3 shrink-0" />
                <span>
                  {{
                    driversStore.driverProgress[item.version]?.stage ===
                    'extracting'
                      ? $t('browsers.driver_stage_extracting_short')
                      : `${driversStore.driverProgress[item.version]?.percent}%`
                  }}
                </span>
              </Badge>
              <Badge v-else-if="item.isActive" variant="default" class="gap-1">
                <Check class="size-3" />
                <span>{{ $t('browsers.driver_selected') }}</span>
              </Badge>
              <Badge v-else-if="item.installed" variant="secondary">
                {{ $t('browsers.drivers_state_installed') }}
              </Badge>
              <Badge v-else variant="outline" class="text-muted-foreground">
                {{ $t('browsers.drivers_state_available') }}
              </Badge>
            </div>
            <div
              class="text-muted-foreground flex items-center gap-3 text-xs tabular-nums"
            >
              <span>{{
                item.sizeMb ? `${item.sizeMb.toFixed(0)} MB` : '—'
              }}</span>
            </div>
          </template>

          <template #footer>
            <DriversTableRowActions
              :actions="rowActions"
              :busy="busyVersion === item.version"
              :driver="item"
              :has-running-sessions="hasRunningSessions"
              :installing="
                isActiveProgressStage(
                  driversStore.driverProgress[item.version]?.stage,
                )
              "
            />
            <Button
              v-if="!item.installed"
              size="sm"
              class="ml-auto touch-manipulation"
              :disabled="
                busyVersion === item.version ||
                isActiveProgressStage(
                  driversStore.driverProgress[item.version]?.stage,
                )
              "
              @click.stop="handleInstall(item.version)"
            >
              <Download data-icon="inline-start" />
              <span>{{ $t('browsers.driver_install_btn') }}</span>
            </Button>
            <Button
              v-else-if="!item.isActive"
              size="sm"
              variant="outline"
              class="ml-auto touch-manipulation"
              :disabled="busyVersion === item.version"
              @click.stop="handleSelect(item.version)"
            >
              <Check data-icon="inline-start" />
              <span>{{ $t('browsers.driver_select_btn') }}</span>
            </Button>
          </template>
        </OperonVxeCard>
      </template>

      <template #version="{ row: item }">
        <div class="flex min-w-0 flex-col gap-0.5 py-0.5">
          <Button
            type="button"
            variant="link"
            size="sm"
            class="text-foreground text-ui-body h-auto w-fit p-0 text-left font-semibold"
            @click.stop="openDriverDetail(item)"
          >
            v{{ item.version }}
          </Button>
          <div
            class="text-ui-caption text-muted-foreground flex flex-wrap items-center gap-1 md:hidden"
          >
            <span class="uppercase">{{ item.channel }}</span>
            <span>·</span>
            <span>{{ item.status }}</span>
            <span v-if="item.sizeMb">· {{ item.sizeMb.toFixed(0) }} MB</span>
          </div>
        </div>
      </template>

      <template #channel="{ row: item }">
        <Badge variant="outline" class="uppercase">{{ item.channel }}</Badge>
      </template>

      <template #status="{ row: item }">
        <Badge :variant="releaseStatusVariant(item.status)">
          {{ item.status }}
        </Badge>
      </template>

      <template #installed="{ row: item }">
        <Badge
          v-if="
            driversStore.driverProgress[item.version] &&
            isActiveProgressStage(
              driversStore.driverProgress[item.version]?.stage,
            )
          "
          variant="secondary"
          class="gap-1 tabular-nums"
          :title="
            formatProgressLabel(driversStore.driverProgress[item.version]!)
          "
        >
          <Spinner class="size-3 shrink-0" />
          <span class="shimmer">
            {{
              driversStore.driverProgress[item.version]?.stage === 'extracting'
                ? $t('browsers.driver_stage_extracting_short')
                : `${driversStore.driverProgress[item.version]?.percent}%`
            }}
          </span>
        </Badge>
        <Badge
          v-else-if="
            driversStore.driverProgress[item.version]?.stage === 'error'
          "
          variant="destructive"
          :title="
            driversStore.driverProgress[item.version]?.error ||
            $t('browsers.browser_action_failed')
          "
        >
          {{ $t('browsers.drivers_state_failed') }}
        </Badge>
        <Badge v-else-if="item.isActive" variant="default" class="gap-1">
          <Check class="size-3" />
          <span>{{ $t('browsers.driver_selected') }}</span>
        </Badge>
        <Badge v-else-if="item.installed" variant="secondary">
          {{ $t('browsers.drivers_state_installed') }}
        </Badge>
        <Badge v-else variant="outline" class="text-muted-foreground">
          {{ $t('browsers.drivers_state_available') }}
        </Badge>
      </template>

      <template #sizeMb="{ row: item }">
        <span class="text-muted-foreground">
          {{ item.sizeMb ? `${item.sizeMb.toFixed(0)} MB` : '—' }}
        </span>
      </template>

      <template #notes="{ row: item }">
        <span
          class="text-muted-foreground block max-w-[340px] truncate"
          :title="item.notes || undefined"
        >
          {{ item.notes || '—' }}
        </span>
      </template>

      <template #actions="{ row: driver }">
        <DriversTableRowActions
          :actions="rowActions"
          :busy="busyVersion === driver.version"
          :driver="driver"
          :has-running-sessions="hasRunningSessions"
          :installing="
            isActiveProgressStage(
              driversStore.driverProgress[driver.version]?.stage,
            )
          "
        />
      </template>

      <template #empty>
        <EmptyState
          class="min-h-[240px]"
          :description="$t('browsers.drivers_empty_desc')"
          :icon="SearchX"
          icon-class="size-5"
          :title="$t('browsers.drivers_empty_title')"
        />
      </template>

      <template #footer>
        <DriversTableMetrics
          :drivers="driversStore.drivers"
          :initial-loading="driversStore.initialLoading"
          :loaded="loadedCount"
          :loading="loadingMore"
          :selected-filters="selectedFilters"
          :total="totalRows"
          @apply-preset="applyFacetPreset"
        />
      </template>

      <template #pagination>
        <OperonVxePagination
          v-if="!infiniteScroll"
          :current-page="currentPage"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 40, 50]"
          :total="totalRows"
          @update:current-page="setCurrentPage"
          @update:page-size="setPageSize"
        />
      </template>
    </OperonVxeGrid>

    <SchemaSheet
      v-if="detailMounted"
      v-model:open="detailOpen"
      mode="view"
      :close-label="$t('common.close')"
      :record="inspectedDriver"
      :schema="detailSchema"
    />
  </div>
</template>

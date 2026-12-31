<script lang="ts" setup>
import type {
  OperonVxeGridExpose,
  TableFilterField,
  VxeGridProps,
} from '@operon/common-ui';

import type { BrowserSessionRow } from '../../api/browsers';

import { computed, onMounted, ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  OperonVxeCard,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  CardDescription,
  CardTitle,
} from '@operon-core/shadcn-ui';

import { Copy, Play, RefreshCw, ShieldCheck } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowserSessionsStore } from '../../stores/browser-sessions';
import { useBrowsersStore } from '../../stores/browsers';
import { sessionStatusTone } from './session-status-helpers';

defineOptions({ name: 'SessionsPanel' });

const emit = defineEmits<{
  launchProfile: [browserId: string];
}>();

const kernel = useKernel();
const sessionsStore = useBrowserSessionsStore();
const browsersStore = useBrowsersStore();

type BrowserSessionGridRow = BrowserSessionRow & { rowId: string };

const gridRef = ref<null | OperonVxeGridExpose<BrowserSessionGridRow>>(null);

const allRows = computed<BrowserSessionGridRow[]>(() =>
  sessionsStore.rows.map((row) => ({
    ...row,
    rowId: `${row.browserId}:${row.domain}`,
  })),
);

const statusFacetOptions = computed(() => [
  { label: `200 · ${$t('browsers.session_status_live')}`, value: '200' },
  {
    label: `403 · ${$t('browsers.session_status_checkpoint')}`,
    value: '403',
  },
  {
    label: `401 · ${$t('browsers.session_status_logged_out')}`,
    value: '401',
  },
  {
    label: `100 · ${$t('browsers.session_status_unverified')}`,
    value: '100',
  },
  {
    label: `404 · ${$t('browsers.session_status_no_session')}`,
    value: '404',
  },
]);

const filterFields = computed<TableFilterField[]>(() => [
  {
    columnId: 'domain',
    options: [...new Set(sessionsStore.rows.map((r) => r.domain))]
      .toSorted()
      .map((d) => ({ label: d, value: d })),
    title: $t('browsers.col_domain'),
  },
  {
    columnId: 'statusCode',
    options: statusFacetOptions.value,
    title: $t('browsers.col_status_code'),
  },
  {
    columnId: 'platformCode',
    options: [...new Set(sessionsStore.rows.map((r) => r.platformCode))]
      .toSorted()
      .map((p) => ({ label: p, value: p })),
    title: $t('browsers.col_platform_code'),
  },
]);

function createSessionsGridOptions(ctx: {
  data: BrowserSessionGridRow[];
  loading: boolean;
}): VxeGridProps<BrowserSessionGridRow> {
  return {
    columns: [
      {
        field: 'browserName',
        minWidth: 160,
        slots: { default: 'browserName' },
        sortable: true,
        title: $t('browsers.col_profile'),
      },
      {
        field: 'domain',
        minWidth: 130,
        sortable: true,
        title: $t('browsers.col_domain'),
      },
      {
        field: 'statusCode',
        slots: { default: 'statusCode' },
        sortable: true,
        title: $t('browsers.col_status_code'),
        width: 150,
      },
      {
        field: 'platformCode',
        minWidth: 135,
        slots: { default: 'platformCode' },
        sortable: true,
        title: $t('browsers.col_platform_code'),
      },
      {
        field: 'accountHint',
        minWidth: 140,
        slots: { default: 'accountHint' },
        sortable: true,
        title: $t('browsers.col_account_hint'),
      },
      {
        field: 'proxy',
        minWidth: 140,
        slots: { default: 'proxy' },
        title: $t('browsers.col_proxy'),
      },
      {
        field: 'detail',
        minWidth: 200,
        title: $t('browsers.col_detail'),
      },
      {
        field: 'checkedAt',
        slots: { default: 'checkedAt' },
        sortable: true,
        title: $t('browsers.col_checked_at'),
        width: 165,
      },
      {
        fixed: 'right',
        slots: { default: 'actions' },
        title: $t('browsers.col_actions'),
        width: 100,
      },
    ],
    data: ctx.data,
    loading: ctx.loading,
  };
}

const fetchPage = createClientVxeFetcher<BrowserSessionGridRow>({
  facetExtractors: {
    domain: (row) => row.domain,
    platformCode: (row) => row.platformCode,
    statusCode: (row) => String(row.statusCode),
  },
  getSource: () => allRows.value,
  matchesKeyword: (row, q) =>
    row.browserName.toLowerCase().includes(q) ||
    row.domain.toLowerCase().includes(q) ||
    row.platformCode.toLowerCase().includes(q) ||
    (row.accountHint ?? '').toLowerCase().includes(q) ||
    (row.detail ?? '').toLowerCase().includes(q),
});

const sessionToggleColumns = computed(() => [
  { field: 'browserName', title: $t('browsers.col_profile') },
  { field: 'domain', title: $t('browsers.col_domain') },
  { field: 'statusCode', title: $t('browsers.col_status_code') },
  { field: 'platformCode', title: $t('browsers.col_platform_code') },
  { field: 'accountHint', title: $t('browsers.col_account_hint') },
  { field: 'proxy', title: $t('browsers.col_proxy') },
  { field: 'detail', title: $t('browsers.col_detail') },
  { field: 'checkedAt', title: $t('browsers.col_checked_at') },
]);

const {
  clearAllFilters,
  clearFilterField,
  currentPage,
  density,
  facetCounts,
  gridOptions,
  onSortChange,
  pageSize,
  searchQuery,
  selectedFilters,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  setViewMode,
  silentRefresh,
  toggleFilter,
  totalRows,
} = useOperonVxeTable<BrowserSessionGridRow>({
  columns: sessionToggleColumns,
  createGridOptions: createSessionsGridOptions,
  defaultPageSize: 50,
  fetchPage,
  filterFields,
  gridRef,
  rowKey: 'rowId',
  storageKey: 'operon:browsers:sessions:v1',
});

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: sessionsStore.loading,
}));

watch(
  () => sessionsStore.rows,
  () => {
    void silentRefresh();
  },
);

onMounted(() => {
  if (!sessionsStore.hasResolved) {
    void sessionsStore.fetchSessions();
  }
});

function formatCheckedAt(val: string): string {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? val : d.toLocaleString();
}

async function recheckRow(row: BrowserSessionRow) {
  try {
    await sessionsStore.runLiveCheck([row.browserId], {
      domains: [row.domain],
      mode: 'selected',
    });
  } catch (error) {
    kernel.events.notify(
      'error',
      error instanceof Error ? error.message : $t('browsers.live_check_failed'),
    );
  }
}

async function copyAccountHint(row: BrowserSessionRow) {
  const value = row.accountHint || row.browserName;
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    kernel.events.notify('success', $t('browsers.copied_value', { value }));
  } catch {}
}

function openProfileBrowser(browserId: string) {
  const exists = browsersStore.items.some((b) => b.id === browserId);
  if (exists) emit('launchProfile', browserId);
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
    <OperonVxeGrid
      ref="gridRef"
      class="min-h-0 flex-1"
      :options="mergedGridOptions"
      @sort-change="onSortChange"
    >
      <template #toolbar="{ viewMode: currentViewMode }">
        <OperonVxeToolbar
          :density="density"
          :facet-counts="facetCounts"
          :filter-fields="filterFields"
          :loading="sessionsStore.loading"
          :on-refresh="() => void sessionsStore.fetchSessions()"
          :on-update-view-mode="setViewMode"
          :search-placeholder="$t('browsers.sessions_search_placeholder')"
          :search-value="searchQuery"
          :selected-filters="selectedFilters"
          :view-mode="currentViewMode"
          @clear-all-filters="clearAllFilters"
          @clear-filter-field="clearFilterField"
          @toggle-filter="toggleFilter"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        />
      </template>

      <template #card-item="{ row }">
        <OperonVxeCard>
          <template #header>
            <div class="flex min-w-0 flex-col gap-0.5">
              <CardTitle class="truncate text-sm font-semibold">
                {{ row.browserName }}
              </CardTitle>
              <CardDescription class="truncate font-mono text-xs">
                {{ row.domain }}
              </CardDescription>
            </div>
          </template>

          <template #content>
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge
                as="button"
                type="button"
                :class="sessionStatusTone(row.statusCode).badgeClass"
                class="cursor-pointer gap-1.5 border font-mono text-[11px]"
                variant="outline"
                @click.stop="toggleFilter('statusCode', String(row.statusCode))"
              >
                <span
                  :class="sessionStatusTone(row.statusCode).dotClass"
                  class="size-1.5 rounded-full"
                ></span>
                {{ row.statusCode }} ·
                {{ $t(sessionStatusTone(row.statusCode).labelKey) }}
              </Badge>
              <Badge
                as="button"
                type="button"
                variant="secondary"
                class="cursor-pointer font-mono text-[11px] font-normal"
                @click.stop="toggleFilter('platformCode', row.platformCode)"
              >
                {{ row.platformCode }}
              </Badge>
            </div>
            <div
              class="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums"
            >
              <span v-if="row.accountHint" class="font-mono">
                {{ row.accountHint }}
              </span>
              <span>{{ formatCheckedAt(row.checkedAt) }}</span>
            </div>
          </template>

          <template #footer>
            <Button
              size="icon-sm"
              variant="outline"
              class="shrink-0 touch-manipulation"
              :disabled="sessionsStore.checking"
              :aria-label="$t('browsers.live_check_recheck')"
              :title="$t('browsers.live_check_recheck')"
              @click="recheckRow(row)"
            >
              <RefreshCw />
            </Button>
            <Button
              size="sm"
              class="ml-auto touch-manipulation"
              @click="openProfileBrowser(row.browserId)"
            >
              <Play data-icon="inline-start" />
              <span>{{ $t('browsers.action_run') }}</span>
            </Button>
          </template>
        </OperonVxeCard>
      </template>

      <template #empty>
        <EmptyState
          :description="$t('browsers.sessions_empty_desc')"
          :icon="ShieldCheck"
          :title="$t('browsers.sessions_empty_title')"
        />
      </template>

      <template #browserName="{ row }">
        <span class="font-medium">{{ row.browserName }}</span>
      </template>

      <template #statusCode="{ row }">
        <Badge
          :class="sessionStatusTone(row.statusCode).badgeClass"
          class="gap-1.5 border font-mono text-[11px]"
          variant="outline"
        >
          <span
            :class="sessionStatusTone(row.statusCode).dotClass"
            class="size-1.5 rounded-full"
          ></span>
          {{ row.statusCode }} ·
          {{ $t(sessionStatusTone(row.statusCode).labelKey) }}
        </Badge>
      </template>

      <template #platformCode="{ row }">
        <code class="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium">
          {{ row.platformCode }}
        </code>
      </template>

      <template #accountHint="{ row }">
        <Button
          v-if="row.accountHint"
          variant="ghost"
          size="sm"
          class="h-auto gap-1 px-1 py-0.5 font-mono text-xs text-foreground/90 hover:text-primary"
          type="button"
          @click="copyAccountHint(row)"
        >
          <span>{{ row.accountHint }}</span>
          <Copy data-icon="inline-end" class="size-3 opacity-60" />
        </Button>
        <span v-else class="text-muted-foreground">—</span>
      </template>

      <template #proxy="{ row }">
        <span class="truncate text-xs text-muted-foreground">
          {{ row.proxy || $t('browsers.direct_connection') }}
        </span>
      </template>

      <template #checkedAt="{ row }">
        <span class="font-mono text-xs text-muted-foreground">
          {{ formatCheckedAt(row.checkedAt) }}
        </span>
      </template>

      <template #actions="{ row }">
        <div class="flex items-center gap-1">
          <Button
            :disabled="sessionsStore.checking"
            class="size-7"
            size="icon"
            :title="$t('browsers.live_check_recheck')"
            variant="ghost"
            @click="recheckRow(row)"
          >
            <RefreshCw class="size-3.5" />
          </Button>
          <Button
            class="size-7"
            size="icon"
            :title="$t('browsers.action_run')"
            variant="ghost"
            @click="openProfileBrowser(row.browserId)"
          >
            <Play class="size-3.5" />
          </Button>
        </div>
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

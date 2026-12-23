<script lang="ts" setup>
import type { OperonVxeGridExpose, VxeGridProps } from '@operon/common-ui';

import type { BrowserSessionRow } from '../../api/browsers';

import { computed, onMounted, ref, watch } from 'vue';

import {
  createClientVxeFetcher,
  EmptyState,
  OperonVxeGrid,
  OperonVxePagination,
  OperonVxeToolbar,
  useOperonVxeTable,
} from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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
const domainFilter = ref('__all__');
const statusFilter = ref('__all__');
const platformFilter = ref('__all__');

const filteredRows = computed<BrowserSessionGridRow[]>(() => {
  return sessionsStore.rows
    .filter((row) => {
      if (
        domainFilter.value !== '__all__' &&
        row.domain !== domainFilter.value
      ) {
        return false;
      }
      if (
        statusFilter.value !== '__all__' &&
        String(row.statusCode) !== statusFilter.value
      ) {
        return false;
      }
      if (
        platformFilter.value !== '__all__' &&
        row.platformCode !== platformFilter.value
      ) {
        return false;
      }
      return true;
    })
    .map((row) => ({ ...row, rowId: `${row.browserId}:${row.domain}` }));
});

const domainOptions = computed(() =>
  [...new Set(sessionsStore.rows.map((r) => r.domain))].toSorted(),
);
const platformOptions = computed(() =>
  [...new Set(sessionsStore.rows.map((r) => r.platformCode))].toSorted(),
);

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
  getSource: () => filteredRows.value,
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
  currentPage,
  density,
  gridOptions,
  onSortChange,
  pageSize,
  searchQuery,
  setCurrentPage,
  setDensity,
  setPageSize,
  setSearchQuery,
  silentRefresh,
  totalRows,
} = useOperonVxeTable<BrowserSessionGridRow>({
  columns: sessionToggleColumns,
  createGridOptions: createSessionsGridOptions,
  defaultPageSize: 50,
  fetchPage,
  gridRef,
  rowKey: 'rowId',
  storageKey: 'operon:browsers:sessions:v1',
});

const mergedGridOptions = computed(() => ({
  ...gridOptions.value,
  loading: sessionsStore.loading,
}));

watch(
  () => [
    sessionsStore.rows,
    domainFilter.value,
    statusFilter.value,
    platformFilter.value,
  ],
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
      <template #toolbar>
        <OperonVxeToolbar
          :density="density"
          :loading="sessionsStore.loading"
          :on-refresh="() => void sessionsStore.fetchSessions()"
          :search-placeholder="$t('browsers.sessions_search_placeholder')"
          :search-value="searchQuery"
          @update:density="setDensity"
          @update:search-value="setSearchQuery"
        >
          <template #extra-actions>
            <div class="flex flex-wrap items-center gap-2">
              <Select v-model="domainFilter">
                <SelectTrigger class="h-8 w-[140px] text-xs">
                  <SelectValue :placeholder="$t('browsers.col_domain')" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">
                    {{ $t('browsers.filter_all_domains') }}
                  </SelectItem>
                  <SelectItem v-for="d in domainOptions" :key="d" :value="d">
                    {{ d }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="statusFilter">
                <SelectTrigger class="h-8 w-[150px] text-xs">
                  <SelectValue :placeholder="$t('browsers.col_status_code')" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">
                    {{ $t('browsers.filter_all_statuses') }}
                  </SelectItem>
                  <SelectItem value="200">200 · Live</SelectItem>
                  <SelectItem value="403">403 · Checkpoint</SelectItem>
                  <SelectItem value="401">401 · Logged out</SelectItem>
                  <SelectItem value="100">100 · Unverified</SelectItem>
                  <SelectItem value="404">404 · No session</SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="platformFilter">
                <SelectTrigger class="h-8 w-[150px] text-xs">
                  <SelectValue
                    :placeholder="$t('browsers.col_platform_code')"
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">
                    {{ $t('browsers.filter_all_platform_codes') }}
                  </SelectItem>
                  <SelectItem v-for="p in platformOptions" :key="p" :value="p">
                    {{ p }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </template>
        </OperonVxeToolbar>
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

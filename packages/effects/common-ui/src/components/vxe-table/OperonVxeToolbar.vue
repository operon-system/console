<script setup lang="ts">
import type { TableRowActionGroup, TableRowActionItem } from '../table-actions';
import type { TableFilterField } from '../table-filter';
import type {
  VxeColumnFixed,
  VxeShadcnColumnOption,
  VxeSortOption,
  VxeTableDensity,
  VxeViewMode,
} from './types';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { $t } from '@operon/locales';

import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Kbd,
  OperonTooltip,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import {
  AlignJustify,
  ArrowUpDown,
  Check,
  ChevronDown,
  Download,
  Infinity as InfinityIcon,
  LayoutGrid,
  List,
  Maximize2,
  Minimize2,
  MousePointerClick,
  RefreshCw,
  Rows3,
  Search,
  Table2,
  X,
} from '@lucide/vue';

import {
  ActionMenuItems,
  filterVisibleActionGroups,
  useActionMenuIcons,
} from '../table-actions';
import { TableActiveFilters, TableFilterMenu } from '../table-filter';
import VxeColumnSettingsPopover from './VxeColumnSettingsPopover.vue';

interface OperonVxeToolbarProps {
  bulkActions?: TableRowActionGroup[];
  bulkLabel?: string;
  columns?: VxeShadcnColumnOption[];
  columnsCustomized?: boolean;
  contextMenuEnabled?: boolean;
  density?: VxeTableDensity;
  facetCounts?: Record<string, Map<string, number>>;
  filterFields?: TableFilterField[];
  hasExtraFilters?: boolean;
  infiniteScroll?: boolean;
  loading?: boolean;
  maximized?: boolean;
  onClearSelection?: () => void;
  onExportCsv?: () => void;
  onRefresh?: () => unknown;
  onSortChange?: (params: {
    field?: string;
    order?: '' | 'asc' | 'desc' | null;
  }) => void;
  onToggleContextMenu?: () => void;
  onToggleInfiniteScroll?: () => void;
  onToggleMaximize?: () => void;
  onUpdateViewMode?: (mode: VxeViewMode) => void;
  searchPlaceholder?: string;
  searchValue?: string;
  selectedCount?: number;
  selectedFilters?: Record<string, string[]>;
  selectedLabel?: string;
  showDensity?: boolean;
  sortField?: string;
  sortOptions?: VxeSortOption[];
  sortOrder?: 'asc' | 'desc';
  viewMode?: VxeViewMode;
}

const props = withDefaults(defineProps<OperonVxeToolbarProps>(), {
  bulkActions: () => [],
  bulkLabel: '',
  columns: () => [],
  columnsCustomized: false,
  contextMenuEnabled: true,
  density: 'normal',
  facetCounts: undefined,
  filterFields: () => [],
  hasExtraFilters: false,
  infiniteScroll: true,
  loading: false,
  maximized: false,
  onClearSelection: undefined,
  onExportCsv: undefined,
  onRefresh: undefined,
  onSortChange: undefined,
  onToggleContextMenu: undefined,
  onToggleInfiniteScroll: undefined,
  onToggleMaximize: undefined,
  onUpdateViewMode: undefined,
  searchPlaceholder: '',
  searchValue: '',
  selectedCount: 0,
  selectedFilters: () => ({}),
  selectedLabel: '',
  showDensity: true,
  sortField: undefined,
  sortOptions: () => [],
  sortOrder: undefined,
  viewMode: 'table',
});

const emit = defineEmits<{
  clearAllFilters: [];
  clearFilterField: [columnId: string];
  reorderColumns: [order: string[]];
  resetColumns: [];
  toggleColumn: [field: string, visible: boolean];
  toggleColumnFixed: [field: string, fixed: VxeColumnFixed];
  toggleFilter: [columnId: string, value: string];
  'update:density': [value: VxeTableDensity];
  'update:searchValue': [value: string];
}>();

const isCardMode = computed(
  () => Boolean(props.onUpdateViewMode) && props.viewMode === 'card',
);

const activeSortValue = computed(() =>
  props.sortField && props.sortOrder
    ? `${props.sortField}:${props.sortOrder}`
    : '',
);

function handleSortValueChange(next: unknown) {
  const raw = String(next ?? '');
  if (!raw) {
    props.onSortChange?.({ field: undefined, order: null });
    return;
  }
  const sep = raw.lastIndexOf(':');
  if (sep <= 0) {
    return;
  }
  const field = raw.slice(0, sep);
  const order = raw.slice(sep + 1);
  if (order === 'asc' || order === 'desc') {
    props.onSortChange?.({ field, order });
  }
}

function handleViewModeChange(next: unknown) {
  if (next !== 'card' && next !== 'table') {
    return;
  }
  props.onUpdateViewMode?.(next);
}

const searchWrapperRef = ref<HTMLElement | null>(null);
const bulkOpen = ref(false);
const densityOpen = ref(false);
const sortOpen = ref(false);
const { showMenuIcons } = useActionMenuIcons();
const localRefreshing = ref(false);
const localSearchQuery = ref(props.searchValue);
let searchDebounceTimer: null | ReturnType<typeof setTimeout> = null;

watch(
  () => props.searchValue,
  (nextValue) => {
    if (searchDebounceTimer === null && nextValue !== localSearchQuery.value) {
      localSearchQuery.value = nextValue;
    }
  },
);

function flushSearchEmit(nextValue: string) {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
  localSearchQuery.value = nextValue;
  emit('update:searchValue', nextValue);
}

function handleSearchInput(val: number | string) {
  const nextValue = String(val ?? '');
  localSearchQuery.value = nextValue;
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer);
  }
  if (!nextValue) {
    flushSearchEmit('');
    return;
  }
  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null;
    emit('update:searchValue', localSearchQuery.value);
  }, 150);
}

async function handleRefreshClick() {
  if (!props.onRefresh || localRefreshing.value) {
    return;
  }
  localRefreshing.value = true;
  try {
    await props.onRefresh();
  } finally {
    localRefreshing.value = false;
  }
}

const visibleBulkGroups = computed(() =>
  filterVisibleActionGroups(props.bulkActions),
);

function handleBulkAction(_item: TableRowActionItem) {
  bulkOpen.value = false;
}

const densityIcon = computed(() => {
  if (props.density === 'compact') {
    return AlignJustify;
  }
  if (props.density === 'comfortable') {
    return Rows3;
  }
  return List;
});

function handleGlobalKeydown(event: KeyboardEvent) {
  if (
    event.key === 'Escape' &&
    props.selectedCount > 0 &&
    props.onClearSelection &&
    !bulkOpen.value &&
    !document.querySelector('[data-state="open"][role="dialog"]')
  ) {
    props.onClearSelection();
    return;
  }
  if (
    event.key !== '/' ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    !searchWrapperRef.value?.offsetParent ||
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(
      (event.target as HTMLElement | null)?.tagName ?? '',
    )
  ) {
    return;
  }
  event.preventDefault();
  searchWrapperRef.value.querySelector('input')?.focus();
}

onMounted(() => window.addEventListener('keydown', handleGlobalKeydown));
onBeforeUnmount(() => {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
  window.removeEventListener('keydown', handleGlobalKeydown);
});
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      class="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between"
    >
      <div ref="searchWrapperRef" class="w-full shrink-0 lg:w-[260px]">
        <InputGroup class="bg-background h-8">
          <InputGroupAddon align="inline-start" class="pointer-events-none">
            <Search class="opacity-70" />
          </InputGroupAddon>
          <InputGroupInput
            :model-value="localSearchQuery"
            :placeholder="searchPlaceholder"
            class="h-full text-ui-input"
            @keydown.enter="flushSearchEmit(localSearchQuery)"
            @update:model-value="handleSearchInput"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              v-if="localSearchQuery"
              size="icon-xs"
              variant="ghost"
              :aria-label="$t('common.clear')"
              :title="$t('common.clear')"
              @click="flushSearchEmit('')"
            >
              <X />
            </InputGroupButton>
            <Kbd
              v-else
              class="pointer-events-none hidden text-ui-caption sm:inline-flex"
            >
              /
            </Kbd>
          </InputGroupAddon>
        </InputGroup>
      </div>

      <div
        class="flex min-w-0 flex-1 flex-nowrap items-center justify-between gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:overflow-visible"
        data-testid="vxe-toolbar-controls-row"
      >
        <div class="flex shrink-0 flex-nowrap items-center gap-1.5">
          <TableFilterMenu
            v-if="filterFields.length > 0"
            :facet-counts="facetCounts"
            :fields="filterFields"
            :selected-filters="selectedFilters"
            @clear-field="(columnId) => emit('clearFilterField', columnId)"
            @toggle="(columnId, val) => emit('toggleFilter', columnId, val)"
          />

          <DropdownMenu
            v-if="selectedCount > 0 && visibleBulkGroups.length > 0"
            v-model:open="bulkOpen"
          >
            <DropdownMenuTrigger as-child>
              <Button
                variant="outline"
                size="sm"
                data-testid="vxe-bulk-trigger"
                class="border-border/80 text-muted-foreground hover:text-foreground h-8 border font-normal transition-colors"
              >
                <span>{{ bulkLabel || $t('common.actions') }}</span>
                <Badge
                  variant="secondary"
                  class="bg-muted text-muted-foreground ml-1.5 h-4 min-w-4 rounded-sm px-1 text-[10px] leading-none font-medium tabular-nums"
                >
                  {{ selectedCount }}
                </Badge>
                <ChevronDown data-icon="inline-end" class="opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" class="min-w-48 w-max max-w-64">
              <template v-if="selectedLabel">
                <DropdownMenuLabel class="text-xs font-medium">
                  {{ selectedLabel }}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
              </template>
              <ActionMenuItems
                :groups="visibleBulkGroups"
                item-class="text-xs"
                test-id-prefix="vxe-bulk"
                @select="handleBulkAction"
              />
              <template v-if="onClearSelection">
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  data-testid="vxe-bulk-clear"
                  class="text-xs"
                  @select="onClearSelection()"
                >
                  <span
                    v-if="
                      showMenuIcons &&
                      visibleBulkGroups.some((g) =>
                        g.items.some((i) => Boolean(i.icon)),
                      )
                    "
                    aria-hidden="true"
                    class="inline-flex size-4 shrink-0 items-center justify-center"
                  >
                    <X class="size-4" />
                  </span>
                  <span>{{ $t('common.clearSelection') }}</span>
                  <Kbd class="ml-auto text-[10px]">Esc</Kbd>
                </DropdownMenuItem>
              </template>
            </DropdownMenuContent>
          </DropdownMenu>

          <slot name="filters-extra"></slot>
        </div>

        <div class="flex shrink-0 flex-nowrap items-center gap-1.5">
          <slot name="actions-extra"></slot>

          <Button
            v-if="onRefresh"
            variant="outline"
            size="icon-sm"
            data-testid="vxe-toolbar-refresh"
            class="text-muted-foreground hover:text-foreground"
            :aria-label="$t('common.refresh')"
            :aria-busy="loading || localRefreshing"
            :title="$t('common.refresh')"
            @click="void handleRefreshClick()"
          >
            <RefreshCw
              :class="(loading || localRefreshing) && 'animate-spin'"
            />
          </Button>

          <OperonTooltip v-if="onExportCsv && isCardMode" side="bottom">
            <template #trigger>
              <span class="inline-flex" tabindex="0">
                <Button
                  variant="outline"
                  size="icon-sm"
                  data-testid="vxe-toolbar-export"
                  class="text-muted-foreground pointer-events-none"
                  :aria-label="$t('common.table.exportCsvTableOnly')"
                  disabled
                >
                  <Download />
                </Button>
              </span>
            </template>
            {{ $t('common.table.exportCsvTableOnly') }}
          </OperonTooltip>
          <Button
            v-else-if="onExportCsv"
            variant="outline"
            size="icon-sm"
            data-testid="vxe-toolbar-export"
            class="text-muted-foreground hover:text-foreground"
            :aria-label="$t('common.table.exportCsv')"
            :title="$t('common.table.exportCsv')"
            @click="onExportCsv()"
          >
            <Download />
          </Button>

          <Popover
            v-if="isCardMode && onSortChange && sortOptions.length > 0"
            v-model:open="sortOpen"
          >
            <PopoverTrigger as-child>
              <Button
                variant="outline"
                size="icon-sm"
                data-testid="vxe-toolbar-sort"
                :class="
                  activeSortValue
                    ? 'border-border bg-accent text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                "
                :aria-label="$t('common.table.sortBy')"
                :aria-pressed="Boolean(activeSortValue)"
                :title="$t('common.table.sortBy')"
              >
                <ArrowUpDown />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" class="w-56 p-1.5">
              <div class="px-2 py-1 text-xs font-medium text-muted-foreground">
                {{ $t('common.table.sortBy') }}
              </div>
              <Separator class="my-1" />
              <div class="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="h-8 w-full justify-between px-2 text-xs font-normal"
                  :class="
                    !activeSortValue && 'bg-accent font-medium text-foreground'
                  "
                  @click="
                    handleSortValueChange('');
                    sortOpen = false;
                  "
                >
                  <span>{{ $t('common.table.sortDefault') }}</span>
                  <Check v-if="!activeSortValue" class="text-primary" />
                </Button>
                <Separator class="my-1" />
                <template v-for="opt in sortOptions" :key="opt.field">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="h-8 w-full justify-between px-2 text-xs font-normal"
                    :class="
                      activeSortValue === `${opt.field}:asc` &&
                      'bg-accent font-medium text-foreground'
                    "
                    @click="
                      handleSortValueChange(`${opt.field}:asc`);
                      sortOpen = false;
                    "
                  >
                    <span class="truncate">
                      {{ opt.title }} · {{ $t('common.table.asc') }}
                    </span>
                    <Check
                      v-if="activeSortValue === `${opt.field}:asc`"
                      class="text-primary shrink-0"
                    />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="h-8 w-full justify-between px-2 text-xs font-normal"
                    :class="
                      activeSortValue === `${opt.field}:desc` &&
                      'bg-accent font-medium text-foreground'
                    "
                    @click="
                      handleSortValueChange(`${opt.field}:desc`);
                      sortOpen = false;
                    "
                  >
                    <span class="truncate">
                      {{ opt.title }} · {{ $t('common.table.desc') }}
                    </span>
                    <Check
                      v-if="activeSortValue === `${opt.field}:desc`"
                      class="text-primary shrink-0"
                    />
                  </Button>
                </template>
              </div>
            </PopoverContent>
          </Popover>

          <ToggleGroup
            v-if="onUpdateViewMode"
            type="single"
            variant="outline"
            size="sm"
            data-testid="vxe-toolbar-view-mode"
            :aria-label="$t('common.table.viewMode')"
            :model-value="viewMode"
            @update:model-value="handleViewModeChange"
          >
            <ToggleGroupItem
              value="table"
              data-testid="vxe-view-table"
              class="h-8 px-2"
              :aria-label="$t('common.table.viewTable')"
              :title="$t('common.table.viewTable')"
            >
              <Table2 />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="card"
              data-testid="vxe-view-card"
              class="h-8 px-2"
              :aria-label="$t('common.table.viewCard')"
              :title="$t('common.table.viewCard')"
            >
              <LayoutGrid />
            </ToggleGroupItem>
          </ToggleGroup>

          <Popover v-if="showDensity && !isCardMode" v-model:open="densityOpen">
            <PopoverTrigger as-child>
              <Button
                variant="outline"
                size="icon-sm"
                data-testid="vxe-toolbar-density"
                class="text-muted-foreground hover:text-foreground"
                :aria-label="$t('common.table.densityNormal')"
                :title="$t('common.table.densityNormal')"
              >
                <component :is="densityIcon" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" class="w-44 p-1.5">
              <div class="flex flex-col gap-0.5">
                <Button
                  v-for="item in [
                    {
                      label: $t('common.table.densityCompact'),
                      value: 'compact' as VxeTableDensity,
                    },
                    {
                      label: $t('common.table.densityNormal'),
                      value: 'normal' as VxeTableDensity,
                    },
                    {
                      label: $t('common.table.densityComfortable'),
                      value: 'comfortable' as VxeTableDensity,
                    },
                  ]"
                  :key="item.value"
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="h-8 w-full justify-between px-2 text-xs font-normal"
                  :class="
                    density === item.value &&
                    'bg-accent font-medium text-foreground'
                  "
                  @click="
                    emit('update:density', item.value);
                    densityOpen = false;
                  "
                >
                  <span>{{ item.label }}</span>
                  <Check v-if="density === item.value" class="text-primary" />
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <Button
            v-if="onToggleContextMenu && !isCardMode"
            variant="outline"
            size="icon-sm"
            data-testid="vxe-toolbar-context-menu"
            :class="
              contextMenuEnabled
                ? 'border-border bg-accent text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            "
            :aria-label="$t('common.table.contextMenu')"
            :aria-pressed="contextMenuEnabled"
            :title="$t('common.table.contextMenu')"
            @click="onToggleContextMenu()"
          >
            <MousePointerClick />
          </Button>

          <Button
            v-if="onToggleInfiniteScroll"
            variant="outline"
            size="icon-sm"
            data-testid="vxe-toolbar-infinite-scroll"
            :class="
              infiniteScroll
                ? 'border-border bg-accent text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            "
            :aria-label="$t('common.table.infiniteScroll')"
            :aria-pressed="infiniteScroll"
            :title="$t('common.table.infiniteScroll')"
            @click="onToggleInfiniteScroll()"
          >
            <InfinityIcon />
          </Button>

          <Button
            v-if="onToggleMaximize"
            variant="outline"
            size="icon-sm"
            data-testid="vxe-toolbar-maximize"
            class="text-muted-foreground hover:text-foreground"
            :aria-label="
              maximized
                ? $t('common.windowRestore')
                : $t('common.windowMaximize')
            "
            :title="
              maximized
                ? $t('common.windowRestore')
                : $t('common.windowMaximize')
            "
            @click="onToggleMaximize()"
          >
            <Minimize2 v-if="maximized" />
            <Maximize2 v-else />
          </Button>

          <VxeColumnSettingsPopover
            v-if="columns.length > 0 && !isCardMode"
            :columns="columns"
            :columns-customized="columnsCustomized"
            @reorder-columns="(order) => emit('reorderColumns', order)"
            @reset-columns="emit('resetColumns')"
            @toggle-column="
              (field, visible) => emit('toggleColumn', field, visible)
            "
            @toggle-column-fixed="
              (field, fixed) => emit('toggleColumnFixed', field, fixed)
            "
          />
        </div>
      </div>
    </div>

    <TableActiveFilters
      v-if="filterFields.length > 0"
      :facet-counts="facetCounts"
      :fields="filterFields"
      :has-extra-filters="hasExtraFilters"
      :selected-filters="selectedFilters"
      @clear-all="emit('clearAllFilters')"
      @clear-field="(columnId) => emit('clearFilterField', columnId)"
      @toggle="(columnId, val) => emit('toggleFilter', columnId, val)"
    />
  </div>
</template>

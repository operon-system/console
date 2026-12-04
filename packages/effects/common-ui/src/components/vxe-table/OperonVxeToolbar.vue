<script setup lang="ts">
import type { TableRowActionGroup, TableRowActionItem } from '../table-actions';
import type { TableFilterField } from '../table-filter';
import type {
  VxeColumnFixed,
  VxeShadcnColumnOption,
  VxeTableDensity,
} from './types';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { $t } from '@operon/locales';

import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Kbd,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
  Spinner,
} from '@operon-core/shadcn-ui';

import {
  AlignJustify,
  ArrowLeftToLine,
  ArrowRightToLine,
  ChevronDown,
  Download,
  Infinity as InfinityIcon,
  List,
  Maximize2,
  Minimize2,
  MousePointerClick,
  RefreshCw,
  Rows3,
  Search,
  Settings2,
  X,
} from '@lucide/vue';

import { TableActiveFilters, TableFilterMenu } from '../table-filter';

interface OperonVxeToolbarProps {
  bulkActions?: TableRowActionGroup[];
  bulkLabel?: string;
  columns?: VxeShadcnColumnOption[];
  contextMenuEnabled?: boolean;
  density?: VxeTableDensity;
  facetCounts?: Record<string, Map<string, number>>;
  filterFields?: TableFilterField[];
  hasExtraFilters?: boolean;
  infiniteScroll?: boolean;
  loading?: boolean;
  maximized?: boolean;
  onExportCsv?: () => void;
  onRefresh?: () => void;
  onToggleContextMenu?: () => void;
  onToggleInfiniteScroll?: () => void;
  onToggleMaximize?: () => void;
  searchPlaceholder?: string;
  searchValue?: string;
  selectedCount?: number;
  selectedFilters?: Record<string, string[]>;
  selectedLabel?: string;
  showDensity?: boolean;
}

const props = withDefaults(defineProps<OperonVxeToolbarProps>(), {
  bulkActions: () => [],
  bulkLabel: '',
  columns: () => [],
  contextMenuEnabled: false,
  density: 'normal',
  facetCounts: undefined,
  filterFields: () => [],
  hasExtraFilters: false,
  infiniteScroll: false,
  loading: false,
  maximized: false,
  onExportCsv: undefined,
  onRefresh: undefined,
  onToggleContextMenu: undefined,
  onToggleInfiniteScroll: undefined,
  onToggleMaximize: undefined,
  searchPlaceholder: '',
  searchValue: '',
  selectedCount: 0,
  selectedFilters: () => ({}),
  selectedLabel: '',
  showDensity: true,
});

const emit = defineEmits<{
  clearAllFilters: [];
  clearFilterField: [columnId: string];
  resetColumns: [];
  toggleColumn: [field: string, visible: boolean];
  toggleColumnFixed: [field: string, fixed: VxeColumnFixed];
  toggleFilter: [columnId: string, value: string];
  'update:density': [value: VxeTableDensity];
  'update:searchValue': [value: string];
}>();

const searchWrapperRef = ref<HTMLElement | null>(null);
const bulkOpen = ref(false);

const canResetColumns = computed(() =>
  props.columns.some((col) => !col.visible || Boolean(col.fixed)),
);

const visibleBulkGroups = computed(() =>
  props.bulkActions
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.hidden),
    }))
    .filter((group) => group.items.length > 0),
);

function handleBulkAction(item: TableRowActionItem) {
  bulkOpen.value = false;
  item.onSelect();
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

function handleGlobalSlash(event: KeyboardEvent) {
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

onMounted(() => window.addEventListener('keydown', handleGlobalSlash));
onBeforeUnmount(() => window.removeEventListener('keydown', handleGlobalSlash));
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      class="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between"
    >
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <div ref="searchWrapperRef" class="w-full sm:w-[230px] lg:w-[260px]">
          <InputGroup class="bg-background h-8">
            <InputGroupAddon align="inline-start" class="pointer-events-none">
              <Search class="opacity-70" />
            </InputGroupAddon>
            <InputGroupInput
              :model-value="searchValue"
              :placeholder="searchPlaceholder"
              class="h-full text-ui-input"
              @update:model-value="
                (val: number | string) =>
                  emit('update:searchValue', String(val ?? ''))
              "
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                v-if="searchValue"
                size="icon-xs"
                variant="ghost"
                :aria-label="$t('common.clear')"
                :title="$t('common.clear')"
                @click="emit('update:searchValue', '')"
              >
                <X />
              </InputGroupButton>
              <Kbd v-else class="pointer-events-none text-ui-caption">/</Kbd>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <TableFilterMenu
          v-if="filterFields.length > 0"
          :facet-counts="facetCounts"
          :fields="filterFields"
          :selected-filters="selectedFilters"
          @clear-field="(columnId) => emit('clearFilterField', columnId)"
          @toggle="(columnId, val) => emit('toggleFilter', columnId, val)"
        />

        <Popover
          v-if="selectedCount > 0 && visibleBulkGroups.length > 0"
          v-model:open="bulkOpen"
        >
          <PopoverTrigger as-child>
            <Button
              variant="outline"
              size="sm"
              data-testid="vxe-bulk-trigger"
              class="border-border/80 text-muted-foreground hover:text-foreground h-8 border font-normal transition-colors"
            >
              <span>{{ bulkLabel || 'Actions' }}</span>
              <Badge
                variant="secondary"
                class="bg-muted text-muted-foreground ml-1.5 h-4 min-w-4 rounded-sm px-1 text-[10px] leading-none font-medium tabular-nums"
              >
                {{ selectedCount }}
              </Badge>
              <ChevronDown data-icon="inline-end" class="opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" class="w-44 p-1">
            <div class="flex flex-col gap-0.5">
              <div
                v-if="selectedLabel"
                class="text-muted-foreground px-2 py-1 text-[11px] font-medium"
              >
                {{ selectedLabel }}
              </div>
              <template
                v-for="(group, groupIndex) in visibleBulkGroups"
                :key="group.id"
              >
                <Separator
                  v-if="groupIndex > 0 || selectedLabel"
                  class="my-0.5"
                />
                <Button
                  v-for="item in group.items"
                  :key="item.id"
                  variant="ghost"
                  size="sm"
                  :data-testid="`vxe-bulk-${item.id}`"
                  :disabled="loading || item.disabled"
                  class="h-8 w-full justify-start px-2 text-xs font-normal"
                  @click="handleBulkAction(item)"
                >
                  {{ item.label }}
                </Button>
              </template>
            </div>
          </PopoverContent>
        </Popover>

        <slot name="filters-extra"></slot>
      </div>

      <div class="flex shrink-0 flex-wrap items-center gap-1.5">
        <slot name="actions-extra"></slot>

        <Button
          v-if="onRefresh"
          variant="outline"
          size="icon-sm"
          data-testid="vxe-toolbar-refresh"
          class="text-muted-foreground hover:text-foreground"
          :aria-label="$t('common.refresh')"
          :title="$t('common.refresh')"
          :disabled="loading"
          @click="onRefresh()"
        >
          <Spinner v-if="loading" />
          <RefreshCw v-else />
        </Button>

        <Button
          v-if="onExportCsv"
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

        <DropdownMenu v-if="showDensity">
          <DropdownMenuTrigger as-child>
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
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-[180px]">
            <DropdownMenuRadioGroup
              :model-value="density"
              @update:model-value="
                (val) => emit('update:density', val as VxeTableDensity)
              "
            >
              <DropdownMenuRadioItem value="compact" class="text-xs">
                <span>{{ $t('common.table.densityCompact') }}</span>
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="normal" class="text-xs">
                <span>{{ $t('common.table.densityNormal') }}</span>
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="comfortable" class="text-xs">
                <span>{{ $t('common.table.densityComfortable') }}</span>
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          v-if="onToggleContextMenu"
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
            maximized ? $t('common.windowRestore') : $t('common.windowMaximize')
          "
          :title="
            maximized ? $t('common.windowRestore') : $t('common.windowMaximize')
          "
          @click="onToggleMaximize()"
        >
          <Minimize2 v-if="maximized" />
          <Maximize2 v-else />
        </Button>

        <DropdownMenu v-if="columns.length > 0">
          <DropdownMenuTrigger as-child>
            <Button
              variant="outline"
              size="icon-sm"
              data-testid="vxe-toolbar-columns"
              class="text-muted-foreground hover:text-foreground"
              :aria-label="$t('common.table.columns')"
              :title="$t('common.table.columns')"
            >
              <Settings2 />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            class="max-h-72 w-64 overflow-y-auto"
          >
            <DropdownMenuLabel class="text-xs">
              {{ $t('common.table.toggleColumns') }}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <div
                v-for="col in columns"
                :key="col.field"
                class="flex items-center gap-1 pr-1"
              >
                <DropdownMenuCheckboxItem
                  class="min-w-0 flex-1 text-xs"
                  :disabled="col.hideable === false"
                  :model-value="col.visible"
                  @select.prevent
                  @update:model-value="
                    (val) => emit('toggleColumn', col.field, Boolean(val))
                  "
                >
                  <span class="truncate">{{ col.title }}</span>
                </DropdownMenuCheckboxItem>
                <div class="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    size="icon-xs"
                    :variant="col.fixed === 'left' ? 'secondary' : 'ghost'"
                    :data-testid="`vxe-column-fix-left-${col.field}`"
                    :disabled="!col.visible && col.fixed !== 'left'"
                    :class="
                      col.fixed === 'left'
                        ? 'text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    "
                    :aria-label="
                      col.fixed === 'left'
                        ? `${col.title}: ${$t('common.table.unpinColumn')}`
                        : `${col.title}: ${$t('common.table.pinLeft')}`
                    "
                    :aria-pressed="col.fixed === 'left'"
                    :title="
                      col.fixed === 'left'
                        ? $t('common.table.unpinColumn')
                        : $t('common.table.pinLeft')
                    "
                    @click.stop.prevent="
                      emit(
                        'toggleColumnFixed',
                        col.field,
                        col.fixed === 'left' ? null : 'left',
                      )
                    "
                  >
                    <ArrowLeftToLine />
                  </Button>
                  <Button
                    type="button"
                    size="icon-xs"
                    :variant="col.fixed === 'right' ? 'secondary' : 'ghost'"
                    :data-testid="`vxe-column-fix-right-${col.field}`"
                    :disabled="!col.visible && col.fixed !== 'right'"
                    :class="
                      col.fixed === 'right'
                        ? 'text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    "
                    :aria-label="
                      col.fixed === 'right'
                        ? `${col.title}: ${$t('common.table.unpinColumn')}`
                        : `${col.title}: ${$t('common.table.pinRight')}`
                    "
                    :aria-pressed="col.fixed === 'right'"
                    :title="
                      col.fixed === 'right'
                        ? $t('common.table.unpinColumn')
                        : $t('common.table.pinRight')
                    "
                    @click.stop.prevent="
                      emit(
                        'toggleColumnFixed',
                        col.field,
                        col.fixed === 'right' ? null : 'right',
                      )
                    "
                  >
                    <ArrowRightToLine />
                  </Button>
                </div>
              </div>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              class="text-xs"
              :disabled="!canResetColumns"
              @select="emit('resetColumns')"
            >
              <span>{{ $t('common.table.resetColumns') }}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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

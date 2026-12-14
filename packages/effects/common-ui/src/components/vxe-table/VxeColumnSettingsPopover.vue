<script setup lang="ts">
import type { VxeColumnFixed, VxeShadcnColumnOption } from './types';

import { computed, ref } from 'vue';

import { $t } from '@operon/locales';

import {
  Badge,
  Button,
  Checkbox,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
  Switch,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  ArrowDown,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUp,
  Check,
  GripVertical,
  Minus,
  RotateCcw,
  Search,
  Settings2,
  X,
} from '@lucide/vue';

import { useActionMenuIcons } from '../table-actions';

defineOptions({ name: 'VxeColumnSettingsPopover' });

const props = defineProps<{
  columns: VxeShadcnColumnOption[];
  columnsCustomized: boolean;
}>();

const emit = defineEmits<{
  reorderColumns: [order: string[]];
  resetColumns: [];
  toggleColumn: [field: string, visible: boolean];
  toggleColumnFixed: [field: string, fixed: VxeColumnFixed];
}>();

const open = ref(false);
const columnSearch = ref('');
const draggingField = ref<null | string>(null);
const dragOverField = ref<null | string>(null);
const { setMenuIcons, showMenuIcons } = useActionMenuIcons();

const canResetColumns = computed(
  () =>
    props.columnsCustomized ||
    props.columns.some((col) => !col.visible || Boolean(col.fixed)),
);

const visibleColumnCount = computed(
  () => props.columns.filter((col) => col.visible).length,
);

const filteredColumns = computed(() => {
  const query = columnSearch.value.trim().toLowerCase();
  if (!query) {
    return props.columns;
  }
  return props.columns.filter(
    (col) =>
      col.title.toLowerCase().includes(query) ||
      col.field.toLowerCase().includes(query),
  );
});

const canReorderColumns = computed(
  () => !columnSearch.value.trim() && props.columns.length > 1,
);

const hideableFilteredColumns = computed(() =>
  filteredColumns.value.filter((col) => col.hideable !== false),
);

const visibleHideableCount = computed(
  () => hideableFilteredColumns.value.filter((col) => col.visible).length,
);

const allFilteredColumnsSelected = computed(
  () =>
    hideableFilteredColumns.value.length > 0 &&
    visibleHideableCount.value === hideableFilteredColumns.value.length,
);

const toggleAllColumnsState = computed<'indeterminate' | boolean>(() => {
  if (visibleHideableCount.value === 0) return false;
  if (allFilteredColumnsSelected.value) return true;
  return 'indeterminate';
});

function toggleAllFilteredColumns() {
  const nextVisible = !allFilteredColumnsSelected.value;
  for (const col of hideableFilteredColumns.value) {
    if (col.visible !== nextVisible) {
      emit('toggleColumn', col.field, nextVisible);
    }
  }
}

function emitReorderedFields(fromIndex: number, toIndex: number) {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex === toIndex ||
    fromIndex >= props.columns.length ||
    toIndex >= props.columns.length
  ) {
    return;
  }
  const next = props.columns.map((col) => col.field);
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) {
    return;
  }
  next.splice(toIndex, 0, moved);
  emit('reorderColumns', next);
}

function moveColumn(index: number, delta: -1 | 1) {
  if (!canReorderColumns.value) {
    return;
  }
  emitReorderedFields(index, index + delta);
}

function handleColumnDragStart(field: string, event: DragEvent) {
  if (!canReorderColumns.value) {
    event.preventDefault();
    return;
  }
  draggingField.value = field;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', field);
  }
}

function handleColumnDragOver(field: string, event: DragEvent) {
  if (!draggingField.value || draggingField.value === field) {
    return;
  }
  event.preventDefault();
  dragOverField.value = field;
}

function handleColumnDrop(targetField: string, event: DragEvent) {
  event.preventDefault();
  const sourceField =
    draggingField.value || event.dataTransfer?.getData('text/plain');
  draggingField.value = null;
  dragOverField.value = null;
  if (!sourceField || sourceField === targetField) {
    return;
  }
  const fromIndex = props.columns.findIndex((c) => c.field === sourceField);
  const toIndex = props.columns.findIndex((c) => c.field === targetField);
  emitReorderedFields(fromIndex, toIndex);
}

function handleColumnDragEnd() {
  draggingField.value = null;
  dragOverField.value = null;
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        variant="outline"
        size="icon-sm"
        data-testid="vxe-toolbar-columns"
        class="text-muted-foreground hover:text-foreground"
        :aria-label="$t('common.table.columns')"
        :aria-expanded="open"
        :title="$t('common.table.columns')"
      >
        <Settings2 />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" class="w-96 max-w-[calc(100vw-2rem)] p-0">
      <div
        class="border-border flex items-center justify-between gap-2 border-b px-3.5 py-2.5"
      >
        <div class="flex min-w-0 items-center gap-2">
          <span class="text-foreground truncate text-sm font-semibold">
            {{ $t('common.table.toggleColumns') }}
          </span>
          <Badge variant="secondary" class="px-2 py-0.5 text-xs tabular-nums">
            {{ visibleColumnCount }}/{{ columns.length }}
          </Badge>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="vxe-columns-reset"
          :disabled="!canResetColumns"
          @click="emit('resetColumns')"
        >
          <RotateCcw data-icon="inline-start" />
          <span>{{ $t('common.table.resetColumns') }}</span>
        </Button>
      </div>

      <div v-if="columns.length > 5" class="border-border border-b px-3 py-2.5">
        <InputGroup class="bg-background h-9">
          <InputGroupAddon align="inline-start" class="pointer-events-none">
            <Search class="opacity-70" />
          </InputGroupAddon>
          <InputGroupInput
            v-model="columnSearch"
            :placeholder="$t('common.table.searchColumns')"
            class="h-full text-sm"
          />
          <InputGroupAddon v-if="columnSearch" align="inline-end">
            <InputGroupButton
              size="icon-sm"
              variant="ghost"
              :aria-label="$t('common.clear')"
              :title="$t('common.clear')"
              @click="columnSearch = ''"
            >
              <X />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </div>

      <div
        v-if="hideableFilteredColumns.length > 1"
        class="border-border flex items-center gap-2 border-b px-3.5 py-2"
      >
        <Checkbox
          id="vxe-col-vis-all"
          :model-value="toggleAllColumnsState"
          data-testid="vxe-column-toggle-all"
          class="data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground data-[state=indeterminate]:border-primary"
          @update:model-value="toggleAllFilteredColumns"
        >
          <Minus
            v-if="toggleAllColumnsState === 'indeterminate'"
            class="size-3.5"
          />
          <Check v-else class="size-3.5" />
        </Checkbox>
        <label
          for="vxe-col-vis-all"
          class="text-muted-foreground hover:text-foreground min-w-0 flex-1 cursor-pointer truncate text-xs font-medium select-none"
        >
          {{
            allFilteredColumnsSelected
              ? $t('common.table.deselectAllColumns')
              : $t('common.table.selectAllColumns')
          }}
        </label>
      </div>

      <div
        v-if="filteredColumns.length > 0"
        class="flex max-h-80 flex-col gap-1 overflow-y-auto p-2"
      >
        <div
          v-for="(col, index) in filteredColumns"
          :key="col.field"
          :draggable="canReorderColumns"
          :data-testid="`vxe-column-row-${col.field}`"
          :class="
            cn(
              'flex items-center gap-2 rounded-md border border-transparent px-2 py-1.5 transition-colors hover:bg-accent/60',
              dragOverField === col.field && 'border-primary/50 bg-accent',
              draggingField === col.field && 'opacity-50',
            )
          "
          @dragstart="handleColumnDragStart(col.field, $event)"
          @dragover="handleColumnDragOver(col.field, $event)"
          @drop="handleColumnDrop(col.field, $event)"
          @dragend="handleColumnDragEnd"
        >
          <span
            :title="
              canReorderColumns ? $t('common.table.dragToReorder') : undefined
            "
            :class="
              cn(
                'text-muted-foreground/70 flex shrink-0 items-center',
                canReorderColumns
                  ? 'cursor-grab hover:text-foreground active:cursor-grabbing'
                  : 'opacity-30',
              )
            "
          >
            <GripVertical class="size-4" />
          </span>

          <Checkbox
            :id="`vxe-col-vis-${col.field}`"
            :model-value="col.visible"
            :disabled="col.hideable === false"
            :data-testid="`vxe-column-toggle-${col.field}`"
            @update:model-value="
              (val) => emit('toggleColumn', col.field, Boolean(val))
            "
          />

          <label
            :for="`vxe-col-vis-${col.field}`"
            :class="
              cn(
                'min-w-0 flex-1 truncate text-sm font-medium select-none',
                col.hideable === false ? 'cursor-default' : 'cursor-pointer',
                !col.visible && 'text-muted-foreground',
              )
            "
          >
            {{ col.title }}
          </label>

          <div class="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              :data-testid="`vxe-column-move-up-${col.field}`"
              :disabled="!canReorderColumns || index === 0"
              class="text-muted-foreground hover:text-foreground"
              :aria-label="`${col.title}: ${$t('common.table.moveColumnUp')}`"
              :title="$t('common.table.moveColumnUp')"
              @click="moveColumn(index, -1)"
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              :data-testid="`vxe-column-move-down-${col.field}`"
              :disabled="
                !canReorderColumns || index === filteredColumns.length - 1
              "
              class="text-muted-foreground hover:text-foreground"
              :aria-label="`${col.title}: ${$t('common.table.moveColumnDown')}`"
              :title="$t('common.table.moveColumnDown')"
              @click="moveColumn(index, 1)"
            >
              <ArrowDown />
            </Button>

            <Separator orientation="vertical" class="mx-1 h-4" />

            <Button
              type="button"
              size="icon-sm"
              :variant="col.fixed === 'left' ? 'secondary' : 'ghost'"
              :data-testid="`vxe-column-fix-left-${col.field}`"
              :disabled="!col.visible && col.fixed !== 'left'"
              :class="
                cn(
                  col.fixed === 'left'
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )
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
              @click="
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
              size="icon-sm"
              :variant="col.fixed === 'right' ? 'secondary' : 'ghost'"
              :data-testid="`vxe-column-fix-right-${col.field}`"
              :disabled="!col.visible && col.fixed !== 'right'"
              :class="
                cn(
                  col.fixed === 'right'
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )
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
              @click="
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
      </div>
      <div v-else class="text-muted-foreground px-3 py-8 text-center text-sm">
        {{ $t('common.noMatchingRecords') }}
      </div>

      <div
        class="border-border flex items-center justify-between gap-2 border-t px-3.5 py-2.5"
      >
        <label
          for="vxe-menu-icons-toggle"
          class="text-muted-foreground cursor-pointer text-xs font-medium select-none"
        >
          {{ $t('common.table.menuIcons') }}
        </label>
        <Switch
          id="vxe-menu-icons-toggle"
          :model-value="showMenuIcons"
          data-testid="vxe-menu-icons-toggle"
          @update:model-value="(val) => setMenuIcons(Boolean(val))"
        />
      </div>
    </PopoverContent>
  </Popover>
</template>

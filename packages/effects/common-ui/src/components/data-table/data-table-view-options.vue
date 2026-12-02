<script setup lang="ts" generic="TData extends RowData">
import type { RowData, VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import { RotateCcw, Settings2 } from '@lucide/vue';

import { getDataTableColumnMeta } from './types';

interface DataTableViewOptionsProps {
  table: VueTable<DataTableFeatures, TData>;
}

const props = defineProps<DataTableViewOptionsProps>();

const open = defineModel<boolean>('open', { default: false });

const hideableColumns = computed(() =>
  props.table
    .getAllColumns()
    .filter((column) => column.accessorFn !== undefined && column.getCanHide()),
);

const hasOverrides = computed(() => {
  const sizing = props.table.atoms.columnSizing?.get() ?? {};
  if (Object.keys(sizing).length > 0) return true;
  const initialVisibility =
    props.table.options.initialState?.columnVisibility ?? {};
  const currentVisibility = props.table.atoms.columnVisibility?.get() ?? {};
  const allKeys = new Set([
    ...Object.keys(initialVisibility),
    ...Object.keys(currentVisibility),
  ]);
  for (const key of allKeys) {
    if ((currentVisibility[key] ?? true) !== (initialVisibility[key] ?? true)) {
      return true;
    }
  }
  return false;
});

function getColumnLabel(
  column: (typeof hideableColumns.value)[number],
): string {
  return getDataTableColumnMeta(column.columnDef.meta)?.label ?? column.id;
}

function handleResetColumns() {
  props.table.resetColumnVisibility(true);
  props.table.resetColumnSizing(true);
}
</script>

<template>
  <DropdownMenu v-model:open="open">
    <DropdownMenuTrigger as-child>
      <Button
        variant="outline"
        size="sm"
        data-testid="data-table-columns-trigger"
        class="text-muted-foreground hover:text-foreground h-8 gap-1.5 font-normal"
        :aria-label="$t('common.table.columns')"
      >
        <Settings2 class="size-3.5 opacity-70" />
        <span class="hidden sm:inline">{{ $t('common.table.columns') }}</span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-[170px]">
      <DropdownMenuLabel class="text-xs">
        {{ $t('common.table.toggleColumns') }}
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuCheckboxItem
          v-for="column in hideableColumns"
          :key="column.id"
          class="capitalize"
          :model-value="column.getIsVisible()"
          @update:model-value="(value) => column.toggleVisibility(!!value)"
        >
          {{ getColumnLabel(column) }}
        </DropdownMenuCheckboxItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        data-testid="data-table-reset-columns"
        class="text-xs"
        :disabled="!hasOverrides"
        @select="handleResetColumns"
      >
        <RotateCcw class="mr-2 size-3.5 opacity-70" />
        <span>{{ $t('common.table.resetColumns') }}</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

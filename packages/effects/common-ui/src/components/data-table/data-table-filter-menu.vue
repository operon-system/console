<script setup lang="ts" generic="TData extends RowData">
import type { RowData, VueTable } from '@tanstack/vue-table';

import type { DataTableFeatures } from './features';
import type { DataTableFilterField } from './types';

import { computed, ref } from 'vue';

import { $t } from '@operon/locales';

import {
  Badge,
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check, ChevronLeft, ChevronRight, ListFilter } from '@lucide/vue';

import DataTableFacetChecklist from './data-table-facet-checklist.vue';
import { getColumnSelectedValues, toggleColumnFacetValue } from './facet-utils';

const props = defineProps<{
  fields: DataTableFilterField[];
  table: VueTable<DataTableFeatures, TData>;
}>();

const open = ref(false);
const activeFieldId = ref<null | string>(null);
const rootQuery = ref('');

const availableFields = computed(() =>
  props.fields.filter(
    (field) =>
      field.options.length > 0 &&
      Boolean(props.table.getColumn(field.columnId)),
  ),
);

const activeField = computed(() =>
  activeFieldId.value
    ? (availableFields.value.find((f) => f.columnId === activeFieldId.value) ??
      null)
    : null,
);

const activeFieldCount = computed(() => {
  let count = 0;
  for (const field of availableFields.value) {
    const selected = getColumnSelectedValues(
      props.table.getColumn(field.columnId),
    );
    if (selected.size > 0) count += 1;
  }
  return count;
});

function selectedCountFor(columnId: string): number {
  return getColumnSelectedValues(props.table.getColumn(columnId)).size;
}

function isOptionSelected(columnId: string, value: string): boolean {
  return getColumnSelectedValues(props.table.getColumn(columnId)).has(value);
}

function handleOpenChange(nextOpen: boolean) {
  open.value = nextOpen;
  if (!nextOpen) {
    activeFieldId.value = null;
    rootQuery.value = '';
  }
}

function selectField(columnId: string) {
  activeFieldId.value = columnId;
  rootQuery.value = '';
}

function goBackToFields() {
  activeFieldId.value = null;
  rootQuery.value = '';
}

function handleRootInput(event: Event) {
  rootQuery.value = (event.target as HTMLInputElement).value;
}
</script>

<template>
  <Popover :open="open" @update:open="handleOpenChange">
    <PopoverTrigger as-child>
      <Button
        variant="outline"
        size="sm"
        data-testid="data-table-filter-trigger"
        :class="
          cn(
            'h-8 border-dashed font-normal transition-colors',
            activeFieldCount > 0
              ? 'border-primary/40 bg-primary/5 text-foreground font-medium'
              : 'border-border/80 text-muted-foreground hover:text-foreground',
          )
        "
      >
        <ListFilter class="mr-1.5 size-3.5 opacity-70" />
        <span>{{ $t('common.filter') }}</span>
        <span
          v-if="activeFieldCount > 0"
          data-testid="data-table-filter-active-dot"
          class="bg-primary ml-1.5 size-1.5 rounded-full"
        ></span>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-[240px] p-0" align="start">
      <DataTableFacetChecklist
        v-if="activeField"
        :key="activeField.columnId"
        :column="table.getColumn(activeField.columnId)"
        :options="activeField.options"
        :placeholder="activeField.title"
      >
        <template #header>
          <div
            class="border-border flex items-center gap-1 border-b px-2 py-1.5"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-6 gap-1 px-1.5 text-xs font-medium"
              @click="goBackToFields"
            >
              <ChevronLeft class="size-3.5" />
              <span>{{ activeField.title }}</span>
            </Button>
          </div>
        </template>
      </DataTableFacetChecklist>

      <Command v-else key="__root__">
        <CommandInput
          :placeholder="$t('common.filter')"
          @input="handleRootInput"
        />
        <CommandList>
          <CommandEmpty>{{ $t('common.noMatchingRecords') }}</CommandEmpty>
          <CommandGroup>
            <CommandItem
              v-for="field in availableFields"
              :key="field.columnId"
              :value="field.title"
              @select="selectField(field.columnId)"
            >
              <component
                :is="field.icon"
                v-if="field.icon"
                class="text-muted-foreground mr-2 size-3.5"
              />
              <span class="truncate">{{ field.title }}</span>
              <span class="ml-auto flex items-center gap-1.5">
                <Badge
                  v-if="selectedCountFor(field.columnId) > 0"
                  variant="secondary"
                  class="rounded-sm px-1 font-mono text-ui-caption font-normal tabular-nums"
                >
                  {{ selectedCountFor(field.columnId) }}
                </Badge>
                <ChevronRight class="size-3.5 opacity-50" />
              </span>
            </CommandItem>
          </CommandGroup>

          <template v-if="rootQuery.trim().length > 0">
            <CommandGroup
              v-for="field in availableFields"
              :key="`quick-${field.columnId}`"
              :heading="field.title"
            >
              <CommandItem
                v-for="option in field.options"
                :key="`${field.columnId}:${option.value}`"
                :value="`${field.title} ${option.label}`"
                @select="
                  toggleColumnFacetValue(
                    table.getColumn(field.columnId),
                    option.value,
                  )
                "
              >
                <div
                  :class="
                    cn(
                      'border-primary mr-2 flex size-4 items-center justify-center rounded-sm border',
                      isOptionSelected(field.columnId, option.value)
                        ? 'bg-primary text-primary-foreground'
                        : 'opacity-50 [&_svg]:invisible',
                    )
                  "
                >
                  <Check class="size-3.5" />
                </div>
                <component
                  :is="option.icon"
                  v-if="option.icon"
                  class="text-muted-foreground mr-2 size-3.5"
                />
                <span class="truncate">{{ option.label }}</span>
              </CommandItem>
            </CommandGroup>
          </template>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
</template>

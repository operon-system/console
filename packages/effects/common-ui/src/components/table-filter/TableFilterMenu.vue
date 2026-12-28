<script setup lang="ts">
import type { TableFilterField } from './types';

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

import TableFacetChecklist from './TableFacetChecklist.vue';

const props = withDefaults(
  defineProps<{
    facetCounts?: Record<string, Map<string, number>>;
    fields: TableFilterField[];
    selectedFilters: Record<string, string[]>;
  }>(),
  {
    facetCounts: undefined,
  },
);

const emit = defineEmits<{
  clearField: [columnId: string];
  toggle: [columnId: string, value: string];
}>();

const open = ref(false);
const activeFieldId = ref<null | string>(null);
const rootQuery = ref('');

const availableFields = computed(() =>
  props.fields.filter((field) => field.options.length > 0),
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
    if ((props.selectedFilters[field.columnId]?.length ?? 0) > 0) {
      count += 1;
    }
  }
  return count;
});

function selectedCountFor(columnId: string): number {
  return props.selectedFilters[columnId]?.length ?? 0;
}

function isOptionSelected(columnId: string, value: string): boolean {
  return (props.selectedFilters[columnId] ?? []).includes(value);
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

function handleClearActiveField() {
  if (activeField.value) {
    emit('clearField', activeField.value.columnId);
  }
}

function handleToggleActiveField(value: string) {
  if (activeField.value) {
    emit('toggle', activeField.value.columnId, value);
  }
}
</script>

<template>
  <Popover :open="open" @update:open="handleOpenChange">
    <PopoverTrigger as-child>
      <Button
        variant="outline"
        size="sm"
        data-testid="data-table-filter-trigger"
        :aria-label="$t('common.filter')"
        :title="$t('common.filter')"
        :class="
          cn(
            'h-8 shrink-0 border font-normal transition-colors',
            activeFieldCount > 0
              ? 'border-primary/40 bg-primary/5 text-foreground px-2 font-medium sm:px-3'
              : 'border-border/80 text-muted-foreground hover:text-foreground w-8 px-0 sm:w-auto sm:px-3',
          )
        "
      >
        <ListFilter data-icon="inline-start" class="opacity-70" />
        <span class="hidden sm:inline">{{ $t('common.filter') }}</span>
        <span
          v-if="activeFieldCount > 0"
          data-testid="data-table-filter-active-dot"
          class="bg-primary ml-1 size-1.5 rounded-full sm:ml-1.5"
        ></span>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-[240px] p-0" align="start">
      <TableFacetChecklist
        v-if="activeField"
        :key="activeField.columnId"
        :facets="facetCounts?.[activeField.columnId]"
        :options="activeField.options"
        :placeholder="activeField.title"
        :selected-values="selectedFilters[activeField.columnId] ?? []"
        @clear="handleClearActiveField"
        @toggle="handleToggleActiveField"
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
              <ChevronLeft data-icon="inline-start" />
              <span>{{ activeField.title }}</span>
            </Button>
          </div>
        </template>
      </TableFacetChecklist>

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
              <span class="truncate">{{ field.title }}</span>
              <span class="ml-auto flex items-center gap-1.5">
                <Badge
                  v-if="selectedCountFor(field.columnId) > 0"
                  variant="secondary"
                  class="rounded-sm px-1 font-mono text-ui-caption font-normal tabular-nums"
                >
                  {{ selectedCountFor(field.columnId) }}
                </Badge>
                <ChevronRight class="opacity-50" />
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
                @select="emit('toggle', field.columnId, option.value)"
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
                <span class="truncate">{{ option.label }}</span>
              </CommandItem>
            </CommandGroup>
          </template>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
import type { TableFilterOption } from './types';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    facets?: Map<string, number>;
    options: TableFilterOption[];
    placeholder?: string;
    selectedValues?: string[];
  }>(),
  {
    facets: undefined,
    placeholder: undefined,
    selectedValues: () => [],
  },
);

const emit = defineEmits<{
  clear: [];
  toggle: [value: string];
}>();

const selectedSet = computed(() => new Set(props.selectedValues));
</script>

<template>
  <Command>
    <slot name="header"></slot>
    <CommandInput :placeholder="placeholder" />
    <CommandList>
      <CommandEmpty>{{ $t('common.noMatchingRecords') }}</CommandEmpty>
      <CommandGroup>
        <CommandItem
          v-for="option in options"
          :key="option.value"
          :value="option.label"
          @select="emit('toggle', option.value)"
        >
          <div
            :class="
              cn(
                'border-primary mr-2 flex size-4 items-center justify-center rounded-sm border',
                selectedSet.has(option.value)
                  ? 'bg-primary text-primary-foreground'
                  : 'opacity-50 [&_svg]:invisible',
              )
            "
          >
            <Check class="size-3.5" />
          </div>
          <span>{{ option.label }}</span>
          <span
            v-if="facets?.get(option.value)"
            class="text-muted-foreground ml-auto flex size-4 items-center justify-center tabular-nums"
          >
            {{ facets.get(option.value) }}
          </span>
        </CommandItem>
      </CommandGroup>

      <template v-if="selectedSet.size > 0">
        <CommandSeparator />
        <CommandGroup>
          <CommandItem
            value="clear-filters"
            class="justify-center text-center"
            @select="emit('clear')"
          >
            {{ $t('common.table.clearFilters') }}
          </CommandItem>
        </CommandGroup>
      </template>
    </CommandList>
  </Command>
</template>

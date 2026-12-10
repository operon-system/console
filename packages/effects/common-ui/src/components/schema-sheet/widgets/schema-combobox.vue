<script setup lang="ts">
import type { SchemaSelectOption } from '../types';

import { computed, ref, useAttrs, watch } from 'vue';

import {
  Badge,
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check, ChevronsUpDown, Plus, X } from '@lucide/vue';

interface Props {
  allowCreate?: boolean;
  clearable?: boolean;
  createPrefix?: string;
  disabled?: boolean;
  emptyText?: string;
  id?: string;
  modelValue?: null | string;
  options?: SchemaSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  testId?: string;
  triggerClass?: string;
}

defineOptions({
  inheritAttrs: false,
});

const attrs = useAttrs();
const props = withDefaults(defineProps<Props>(), {
  allowCreate: true,
  clearable: false,
  createPrefix: '+',
  disabled: false,
  emptyText: '—',
  id: undefined,
  modelValue: '',
  options: () => [],
  placeholder: 'Select...',
  searchPlaceholder: 'Search...',
  testId: undefined,
  triggerClass: undefined,
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const open = ref(false);
const searchQuery = ref('');

watch(open, (isOpen) => {
  if (!isOpen) {
    searchQuery.value = '';
  }
});

const currentValue = computed(() => String(props.modelValue ?? '').trim());

const matchedOption = computed(() => {
  if (!currentValue.value) return undefined;
  const lower = currentValue.value.toLowerCase();
  return (
    props.options.find((opt) => opt.value === currentValue.value) ??
    props.options.find((opt) => opt.value.toLowerCase() === lower)
  );
});

const displayLabel = computed(
  () => matchedOption.value?.label ?? currentValue.value,
);

const normalizedSearch = computed(() => searchQuery.value.trim());

const exactExistingMatch = computed(() => {
  const q = normalizedSearch.value.toLowerCase();
  if (!q) return undefined;
  return props.options.find(
    (opt) => opt.value.toLowerCase() === q || opt.label.toLowerCase() === q,
  );
});

const canCreate = computed(() =>
  Boolean(
    props.allowCreate && normalizedSearch.value && !exactExistingMatch.value,
  ),
);

function selectValue(value: string) {
  emit('update:modelValue', value.trim());
  open.value = false;
}

function handleClear(event: MouseEvent) {
  event.stopPropagation();
  emit('update:modelValue', '');
}

function onSearchInput(event: Event) {
  searchQuery.value = (event.target as HTMLInputElement).value;
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        v-bind="attrs"
        :id="props.id"
        :aria-expanded="open"
        :class="
          cn(
            'border-input bg-background hover:bg-accent/40 h-9 w-full justify-between px-3 font-normal',
            !currentValue && 'text-muted-foreground',
            props.triggerClass,
          )
        "
        :data-testid="props.testId ?? (attrs['data-testid'] as string | undefined)"
        :disabled="props.disabled"
        role="combobox"
        type="button"
        variant="outline"
      >
        <span class="flex min-w-0 items-center gap-1.5 truncate">
          <span class="truncate">{{
            displayLabel || props.placeholder
          }}</span>
          <Badge
            v-if="matchedOption?.badge"
            class="h-4 px-1 text-[10px] font-normal tabular-nums"
            variant="secondary"
          >
            {{ matchedOption.badge }}
          </Badge>
        </span>
        <span class="ml-2 flex shrink-0 items-center gap-1">
          <X
            v-if="props.clearable && currentValue && !props.disabled"
            class="text-muted-foreground hover:text-foreground size-3.5"
            @click="handleClear"
          />
          <ChevronsUpDown class="text-muted-foreground size-3.5 opacity-60" />
        </span>
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" class="w-[--reka-popover-trigger-width] p-0">
      <Command>
        <CommandInput
          :placeholder="props.searchPlaceholder"
          @input="onSearchInput"
        />
        <CommandList>
          <CommandEmpty>{{ props.emptyText }}</CommandEmpty>
          <CommandGroup v-if="props.options.length > 0">
            <CommandItem
              v-for="opt in props.options"
              :key="opt.value"
              :disabled="opt.disabled"
              :value="opt.value"
              @select="() => selectValue(opt.value)"
            >
              <Check
                :class="
                  cn(
                    'size-3.5 shrink-0',
                    currentValue.toLowerCase() === opt.value.toLowerCase()
                      ? 'opacity-100'
                      : 'opacity-0',
                  )
                "
              />
              <span class="min-w-0 flex-1 truncate">{{ opt.label }}</span>
              <Badge
                v-if="opt.badge"
                class="ml-auto h-4 px-1.5 text-[10px] font-normal tabular-nums"
                variant="secondary"
              >
                {{ opt.badge }}
              </Badge>
            </CommandItem>
          </CommandGroup>
          <CommandSeparator
            v-if="canCreate && props.options.length > 0"
          />
          <CommandGroup v-if="canCreate">
            <CommandItem
              :value="`__create__:${normalizedSearch}`"
              @select="() => selectValue(normalizedSearch)"
            >
              <Plus class="text-primary size-3.5 shrink-0" />
              <span class="truncate">
                {{ props.createPrefix }} "{{ normalizedSearch }}"
              </span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
</template>

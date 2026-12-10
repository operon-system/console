<script setup lang="ts">
import type { SchemaSelectOption } from '../types';

import { computed, ref, useAttrs } from 'vue';

import {
  Badge,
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

import { Check, Plus, X } from '@lucide/vue';

interface Props {
  disabled?: boolean;
  emptyText?: string;
  id?: string;
  inlineSuggestions?: boolean;
  lowercase?: boolean;
  maxTags?: number;
  modelValue?: null | string | string[];
  placeholder?: string;
  searchPlaceholder?: string;
  suggestions?: Array<SchemaSelectOption | string>;
  testId?: string;
  valueType?: 'array' | 'csv';
}

const attrs = useAttrs();
const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  emptyText: '—',
  id: undefined,
  inlineSuggestions: false,
  lowercase: true,
  maxTags: 20,
  modelValue: () => [],
  placeholder: 'tag1, tag2...',
  searchPlaceholder: 'Search...',
  suggestions: () => [],
  testId: undefined,
  valueType: 'array',
});

const emit = defineEmits<{
  'update:modelValue': [value: string | string[]];
}>();

const inputRef = ref<HTMLInputElement | null>(null);
const draft = ref('');
const suggestionsOpen = ref(false);

function formatItem(raw: string): string {
  const trimmed = raw.trim();
  return props.lowercase ? trimmed.toLowerCase() : trimmed;
}

function itemKey(raw: string): string {
  return raw.trim().toLowerCase();
}

function normalizeTagList(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const formatted = formatItem(item);
    const key = itemKey(formatted);
    if (!formatted || seen.has(key)) continue;
    seen.add(key);
    out.push(formatted);
    if (out.length >= props.maxTags) break;
  }
  return out;
}

const tags = computed<string[]>(() => {
  const raw = Array.isArray(props.modelValue)
    ? props.modelValue.map(String)
    : String(props.modelValue ?? '').split(',');
  return normalizeTagList(raw);
});

const selectedKeySet = computed(() => new Set(tags.value.map(itemKey)));

const normalizedSuggestions = computed<SchemaSelectOption[]>(() => {
  const map = new Map<string, SchemaSelectOption>();
  for (const item of props.suggestions) {
    const opt: SchemaSelectOption =
      typeof item === 'string' ? { label: item, value: item } : item;
    const formatted = formatItem(opt.value);
    const key = itemKey(formatted);
    if (!formatted || map.has(key)) continue;
    map.set(key, { ...opt, label: opt.label || formatted, value: formatted });
  }
  return [...map.values()];
});

function emitTags(next: string[]) {
  const normalized = normalizeTagList(next);
  emit(
    'update:modelValue',
    props.valueType === 'csv' ? normalized.join(', ') : normalized,
  );
}

function addFromText(raw: string) {
  const parts = raw
    .split(',')
    .map((s) => formatItem(s))
    .filter(Boolean);
  if (parts.length === 0) return;
  emitTags([...tags.value, ...parts]);
}

function commitDraft() {
  if (!draft.value.trim()) {
    draft.value = '';
    return;
  }
  addFromText(draft.value);
  draft.value = '';
}

function removeTag(tag: string) {
  if (props.disabled) return;
  const targetKey = itemKey(tag);
  emitTags(tags.value.filter((item) => itemKey(item) !== targetKey));
}

function toggleSuggestion(value: string) {
  const formatted = formatItem(value);
  const key = itemKey(formatted);
  if (!formatted || props.disabled) return;
  if (selectedKeySet.value.has(key)) {
    removeTag(formatted);
    return;
  }
  emitTags([...tags.value, formatted]);
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ',') {
    if (draft.value.trim()) {
      event.preventDefault();
      commitDraft();
    } else if (event.key === ',') {
      event.preventDefault();
    }
    return;
  }
  if (event.key === 'Backspace' && !draft.value && tags.value.length > 0) {
    const last = tags.value.at(-1);
    if (last) removeTag(last);
  }
}

function onInput(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (value.includes(',')) {
    addFromText(value);
    draft.value = '';
    return;
  }
  draft.value = value;
}

function focusInput() {
  if (!props.disabled) {
    inputRef.value?.focus();
  }
}
</script>

<template>
  <div
    :data-testid="props.testId ?? (attrs['data-testid'] as string | undefined)"
    class="flex w-full flex-col gap-1.5"
  >
    <div
      :class="
        cn(
          'border-input bg-background focus-within:border-ring focus-within:ring-ring/50 flex min-h-9 w-full flex-wrap items-center gap-1 rounded-md border px-2 py-1 text-sm shadow-xs transition-[color,box-shadow] focus-within:ring-[3px]',
          props.disabled && 'cursor-not-allowed opacity-50',
        )
      "
      @click="focusInput"
    >
      <Badge
        v-for="tag in tags"
        :key="tag"
        class="h-5 gap-1 rounded px-1.5 py-0 text-xs font-medium"
        variant="secondary"
      >
        <span class="max-w-[240px] truncate">{{ tag }}</span>
        <button
          v-if="!props.disabled"
          :aria-label="`Remove ${tag}`"
          class="text-muted-foreground hover:text-foreground rounded-xs outline-none"
          type="button"
          @click.stop="removeTag(tag)"
        >
          <X class="size-3" />
        </button>
      </Badge>
      <input
        :id="props.id"
        ref="inputRef"
        :disabled="props.disabled"
        :placeholder="tags.length === 0 ? props.placeholder : ''"
        :value="draft"
        class="placeholder:text-muted-foreground min-w-[84px] flex-1 bg-transparent py-0.5 text-sm outline-none disabled:cursor-not-allowed"
        type="text"
        @blur="commitDraft"
        @input="onInput"
        @keydown="onKeydown"
      />
      <Popover
        v-if="normalizedSuggestions.length > 0 && !props.disabled"
        v-model:open="suggestionsOpen"
      >
        <PopoverTrigger as-child>
          <button
            :aria-expanded="suggestionsOpen"
            class="text-muted-foreground hover:bg-accent hover:text-foreground inline-flex size-6 shrink-0 items-center justify-center rounded-sm transition-colors"
            type="button"
            @click.stop
          >
            <Plus class="size-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" class="w-72 p-0">
          <Command>
            <CommandInput :placeholder="props.searchPlaceholder" />
            <CommandList>
              <CommandEmpty>{{ props.emptyText }}</CommandEmpty>
              <CommandGroup>
                <CommandItem
                  v-for="opt in normalizedSuggestions"
                  :key="opt.value"
                  :value="`${opt.label} ${opt.value}`"
                  @select="() => toggleSuggestion(opt.value)"
                >
                  <Check
                    :class="
                      cn(
                        'size-3.5 shrink-0',
                        selectedKeySet.has(itemKey(opt.value))
                          ? 'opacity-100'
                          : 'opacity-0',
                      )
                    "
                  />
                  <span class="min-w-0 flex-1 truncate">{{ opt.label }}</span>
                  <Badge
                    v-if="opt.badge"
                    class="ml-auto h-4 max-w-[140px] truncate px-1.5 text-[10px] font-normal tabular-nums"
                    variant="secondary"
                  >
                    {{ opt.badge }}
                  </Badge>
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>

    <div
      v-if="
        props.inlineSuggestions &&
        normalizedSuggestions.length > 0 &&
        !props.disabled
      "
      class="flex flex-wrap items-center gap-1"
    >
      <button
        v-for="opt in normalizedSuggestions"
        :key="`quick-${opt.value}`"
        :class="
          cn(
            'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] transition-colors',
            selectedKeySet.has(itemKey(opt.value))
              ? 'border-primary/40 bg-primary/10 text-primary'
              : 'border-border/70 bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground',
          )
        "
        :title="opt.value"
        type="button"
        @click="toggleSuggestion(opt.value)"
        @mousedown.prevent
      >
        <Check
          v-if="selectedKeySet.has(itemKey(opt.value))"
          class="size-2.5 shrink-0"
        />
        <Plus v-else class="size-2.5 shrink-0" />
        <span>{{ opt.label }}</span>
      </button>
    </div>
  </div>
</template>

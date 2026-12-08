<script setup lang="ts">
import type { Component } from 'vue';

import type { SchemaSelectOption } from '../types';

import { computed, ref, useAttrs } from 'vue';

import {
  Avatar,
  AvatarFallback,
  Button,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { ListFilter, Pencil } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    allowCustom?: boolean;
    disabled?: boolean;
    fallbackIcon?: Component;
    id?: string;
    modelValue?: null | string;
    nullableSentinel?: string;
    options?: SchemaSelectOption[];
    placeholder?: string;
    testId?: string;
    triggerClass?: string;
  }>(),
  {
    allowCustom: false,
    disabled: false,
    fallbackIcon: undefined,
    id: undefined,
    modelValue: undefined,
    nullableSentinel: undefined,
    options: () => [],
    placeholder: 'Select...',
    testId: undefined,
    triggerClass: 'text-ui-input h-10 w-full sm:h-9',
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: null | string];
}>();

const attrs = useAttrs();
const customTextMode = ref(false);
const resolvedTestId = computed(() => {
  if (props.testId) return props.testId;
  return typeof attrs['data-testid'] === 'string'
    ? attrs['data-testid']
    : undefined;
});

const normalizedValue = computed(() => {
  if (props.modelValue === null || props.modelValue === undefined) {
    return props.nullableSentinel ?? undefined;
  }
  return String(props.modelValue);
});

const effectiveOptions = computed(() => {
  const val = normalizedValue.value;
  if (!val || props.options.some((opt) => opt.value === val)) {
    return props.options;
  }
  return [...props.options, { label: val, value: val }];
});

const selectedOption = computed(() =>
  effectiveOptions.value.find((opt) => opt.value === normalizedValue.value),
);

function handleUpdate(val: unknown) {
  const str = val === undefined || val === null ? '' : String(val);
  if (props.nullableSentinel && str === props.nullableSentinel) {
    emit('update:modelValue', null);
    return;
  }
  emit('update:modelValue', str);
}

function handleCustomInput(val: number | string) {
  const text = String(val ?? '');
  if (props.nullableSentinel && text === '') {
    emit('update:modelValue', null);
    return;
  }
  emit('update:modelValue', text);
}
</script>

<template>
  <div :class="cn('w-full', allowCustom && 'flex items-center gap-1.5')">
    <Input
      v-if="allowCustom && customTextMode"
      :id="id"
      :data-testid="
        resolvedTestId ? `${resolvedTestId}-custom-input` : undefined
      "
      :disabled="disabled"
      :placeholder="placeholder"
      :model-value="String(modelValue ?? '')"
      class="text-ui-input h-10 min-w-0 flex-1 sm:h-9"
      @update:model-value="handleCustomInput"
    />
    <Select
      v-else
      :disabled="disabled"
      :model-value="normalizedValue"
      @update:model-value="handleUpdate"
    >
      <SelectTrigger
        :id="id"
        :data-testid="allowCustom ? undefined : resolvedTestId"
        :class="cn(triggerClass, allowCustom && 'min-w-0 flex-1')"
      >
        <SelectValue :placeholder="placeholder">
          <div v-if="selectedOption" class="flex items-center gap-2 truncate">
            <Avatar
              v-if="selectedOption.initials"
              class="size-4 shrink-0 text-[9px]"
            >
              <AvatarFallback
                :class="cn('font-semibold', selectedOption.avatarClass)"
              >
                {{ selectedOption.initials }}
              </AvatarFallback>
            </Avatar>
            <component
              :is="selectedOption.icon || fallbackIcon"
              v-else-if="selectedOption.icon || fallbackIcon"
              class="text-muted-foreground size-3.5 shrink-0"
            />
            <span
              :class="
                cn(
                  'truncate',
                  selectedOption.italic && 'text-muted-foreground italic',
                )
              "
            >
              {{ selectedOption.label }}
            </span>
          </div>
          <div
            v-else-if="fallbackIcon && modelValue"
            class="flex items-center gap-2 truncate"
          >
            <component
              :is="fallbackIcon"
              class="text-muted-foreground size-3.5 shrink-0"
            />
            <span class="truncate">{{ modelValue }}</span>
          </div>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem
            v-for="opt in effectiveOptions"
            :key="opt.value"
            :value="opt.value"
            :disabled="opt.disabled"
            class="text-ui-body"
          >
            <div class="flex w-full items-center gap-2">
              <Avatar v-if="opt.initials" class="size-5 shrink-0 text-xs">
                <AvatarFallback :class="cn('font-semibold', opt.avatarClass)">
                  {{ opt.initials }}
                </AvatarFallback>
              </Avatar>
              <component
                :is="opt.icon"
                v-else-if="opt.icon"
                class="text-muted-foreground size-3.5 shrink-0"
              />
              <span
                :class="
                  cn('truncate', opt.italic && 'text-muted-foreground italic')
                "
              >
                {{ opt.label }}
              </span>
              <span
                v-if="opt.badge"
                class="text-ui-caption text-muted-foreground ml-auto"
              >
                {{ opt.badge }}
              </span>
            </div>
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
    <Button
      v-if="allowCustom"
      type="button"
      variant="outline"
      size="icon"
      :disabled="disabled"
      :data-testid="
        resolvedTestId ? `${resolvedTestId}-custom-toggle` : undefined
      "
      :title="customTextMode ? 'Choose preset' : 'Enter custom value'"
      class="size-9 shrink-0"
      @click="customTextMode = !customTextMode"
    >
      <ListFilter v-if="customTextMode" class="size-3.5" />
      <Pencil v-else class="size-3.5" />
    </Button>
  </div>
</template>

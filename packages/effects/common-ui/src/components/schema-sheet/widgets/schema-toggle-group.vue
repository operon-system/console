<script setup lang="ts">
import type { SchemaSelectOption } from '../types';

import { computed } from 'vue';

import { ToggleGroup, ToggleGroupItem } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    modelValue?: number | string | string[];
    mono?: boolean;
    multiple?: boolean;
    options?: SchemaSelectOption[];
    testId?: string;
  }>(),
  {
    disabled: false,
    modelValue: undefined,
    mono: false,
    multiple: false,
    options: () => [],
    testId: undefined,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string | string[]];
}>();

const singleValue = computed(() =>
  props.modelValue === undefined ||
  props.modelValue === null ||
  Array.isArray(props.modelValue)
    ? ''
    : String(props.modelValue),
);

const multipleValue = computed(() =>
  Array.isArray(props.modelValue) ? props.modelValue.map(String) : [],
);

function handleSingleUpdate(val: unknown) {
  if (typeof val !== 'string' || !val) return;
  emit('update:modelValue', val);
}

function handleMultipleUpdate(val: unknown) {
  if (!Array.isArray(val)) return;
  emit('update:modelValue', val.map(String));
}
</script>

<template>
  <ToggleGroup
    v-if="multiple"
    type="multiple"
    variant="outline"
    size="sm"
    class="flex w-full flex-wrap justify-start"
    :disabled="disabled"
    :model-value="multipleValue"
    @update:model-value="handleMultipleUpdate"
  >
    <ToggleGroupItem
      v-for="opt in options"
      :key="opt.value"
      :value="opt.value"
      :data-testid="testId ? `${testId}-${opt.value}` : undefined"
      :disabled="opt.disabled || disabled"
      :class="
        cn(
          'data-[state=on]:border-foreground/25 data-[state=on]:bg-accent data-[state=on]:font-medium',
          mono && 'data-[state=on]:font-semibold',
        )
      "
    >
      <component :is="opt.icon" v-if="opt.icon" class="mr-1.5 size-3.5" />
      <span>{{ opt.label }}</span>
    </ToggleGroupItem>
  </ToggleGroup>
  <ToggleGroup
    v-else
    type="single"
    variant="outline"
    size="sm"
    class="w-full"
    :disabled="disabled"
    :model-value="singleValue"
    @update:model-value="handleSingleUpdate"
  >
    <ToggleGroupItem
      v-for="opt in options"
      :key="opt.value"
      :value="opt.value"
      :data-testid="testId ? `${testId}-${opt.value}` : undefined"
      :disabled="opt.disabled || disabled"
      :class="
        cn(
          'data-[state=on]:border-foreground/25 data-[state=on]:bg-accent flex-1 data-[state=on]:font-medium',
          mono && 'data-[state=on]:font-semibold',
        )
      "
    >
      <component :is="opt.icon" v-if="opt.icon" class="mr-1.5 size-3.5" />
      <span>{{ opt.label }}</span>
    </ToggleGroupItem>
  </ToggleGroup>
</template>

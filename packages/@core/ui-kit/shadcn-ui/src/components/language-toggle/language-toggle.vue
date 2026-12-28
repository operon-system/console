<script lang="ts" setup>
import { computed, useAttrs } from 'vue';

import { Languages } from '@lucide/vue';

import { Button } from '../../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../../ui/dropdown-menu';

export interface OperonLanguageOption {
  label: string;
  shortLabel?: string;
  value: string;
}

defineOptions({
  name: 'OperonLanguageToggle',
  inheritAttrs: false,
});

const props = withDefaults(
  defineProps<{
    ariaLabel?: string;
    options: OperonLanguageOption[];
    showShortLabel?: boolean;
    title?: string;
    triggerSize?: 'icon' | 'icon-sm' | 'sm';
    triggerVariant?: 'ghost' | 'outline';
  }>(),
  {
    ariaLabel: 'Switch language',
    showShortLabel: false,
    title: undefined,
    triggerSize: 'icon',
    triggerVariant: 'ghost',
  },
);

const modelValue = defineModel<string>({ required: true });
const attrs = useAttrs();

const activeOption = computed(() =>
  props.options.find((item) => item.value === modelValue.value),
);

const shortLabel = computed(
  () =>
    activeOption.value?.shortLabel ??
    activeOption.value?.value.slice(0, 2).toUpperCase() ??
    '',
);

function handleSelect(value: unknown) {
  if (typeof value === 'string' && value !== modelValue.value) {
    modelValue.value = value;
  }
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        v-bind="attrs"
        :aria-label="props.ariaLabel"
        :size="props.triggerSize"
        :title="props.title ?? props.ariaLabel"
        :variant="props.triggerVariant"
        type="button"
      >
        <Languages
          :data-icon="props.showShortLabel ? 'inline-start' : undefined"
        />
        <span
          v-if="props.showShortLabel && shortLabel"
          class="font-mono text-xs font-medium uppercase"
        >
          {{ shortLabel }}
        </span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuRadioGroup
        :model-value="modelValue"
        @update:model-value="handleSelect"
      >
        <DropdownMenuRadioItem
          v-for="item in props.options"
          :key="item.value"
          :data-testid="`lang-option-${item.value}`"
          :value="item.value"
        >
          {{ item.label }}
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<script setup lang="ts">
import { useId, watch } from 'vue';

import { $t } from '@operon/locales';

import {
  Label,
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { usePrefField } from '../pref-field';

defineOptions({
  name: 'PreferenceFontSize',
});

const modelValue = usePrefField('theme', 'fontSize');

const fontSizeId = useId();
const min = 15;
const max = 22;
const step = 1;
const presets = [15, 16, 18, 20] as const;

// Clamp input value between min and max
watch(
  modelValue,
  (newValue) => {
    if (newValue < min) {
      modelValue.value = min;
    } else if (newValue > max) {
      modelValue.value = max;
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="my-1 flex flex-col gap-3 px-2 py-1">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <Label :for="fontSizeId">{{ $t('preferences.theme.fontSize') }}</Label>
        <p
          :id="`${fontSizeId}-description`"
          class="text-ui-caption text-muted-foreground"
        >
          {{ $t('preferences.theme.fontSizeTip') }}
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <ToggleGroup
          :model-value="String(modelValue)"
          type="single"
          size="sm"
          :spacing="1"
          class="hidden sm:flex"
          @update:model-value="(val) => val && (modelValue = Number(val))"
        >
          <ToggleGroupItem
            v-for="preset in presets"
            :key="preset"
            :value="String(preset)"
            class="h-7 px-2 font-mono text-ui-caption tabular-nums"
          >
            {{ preset }}
          </ToggleGroupItem>
        </ToggleGroup>
        <NumberField
          v-model="modelValue"
          :max="max"
          :min="min"
          :step="step"
          class="w-32"
        >
          <NumberFieldContent>
            <NumberFieldDecrement />
            <NumberFieldInput
              :id="fontSizeId"
              :aria-describedby="`${fontSizeId}-description`"
            />
            <NumberFieldIncrement />
          </NumberFieldContent>
        </NumberField>
        <span class="font-mono text-ui-caption text-muted-foreground">px</span>
      </div>
    </div>

    <div class="rounded-lg border border-border/60 bg-muted/30 p-3 text-left">
      <div
        class="mb-1 text-ui-caption font-medium tracking-wider text-muted-foreground uppercase"
      >
        {{ $t('preferences.typography.previewTitle') }}
      </div>
      <p class="text-ui-body text-foreground leading-relaxed">
        {{ $t('preferences.typography.previewSample') }}
      </p>
      <p
        class="mt-1 font-mono text-ui-caption text-muted-foreground tabular-nums"
      >
        {{ $t('preferences.typography.previewMono') }}
      </p>
    </div>
  </div>
</template>

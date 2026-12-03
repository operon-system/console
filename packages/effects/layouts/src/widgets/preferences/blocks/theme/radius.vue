<script setup lang="ts">
import { ToggleGroup, ToggleGroupItem } from '@operon-core/shadcn-ui';

import { usePrefField } from '../pref-field';

defineOptions({
  name: 'PreferenceRadius',
});

const modelValue = usePrefField('theme', 'radius');

const items = [
  { label: '0', value: '0' },
  { label: '0.25', value: '0.25' },
  { label: '0.5', value: '0.5' },
  { label: '0.75', value: '0.75' },
  { label: '1', value: '1' },
];
</script>

<template>
  <ToggleGroup v-model="modelValue" size="sm" type="single" variant="outline">
    <template v-for="item in items" :key="item.value">
      <ToggleGroupItem :value="item.value" class="w-16">
        {{ item.label }}
      </ToggleGroupItem>
    </template>
  </ToggleGroup>
</template>

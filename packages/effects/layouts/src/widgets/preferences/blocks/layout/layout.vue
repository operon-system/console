<script setup lang="ts">
import type { SelectOption } from '@operon/types';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import { usePrefField } from '../pref-field';
import SelectItem from '../select-item.vue';

defineOptions({
  name: 'PreferenceLayout',
});

const modelValue = usePrefField('app', 'layout');

const layoutItems = computed((): SelectOption[] => [
  {
    label: $t('preferences.vertical'),
    value: 'sidebar-nav',
  },
  {
    label: $t('preferences.horizontal'),
    value: 'header-nav',
  },
  {
    label: $t('preferences.headerSidebarNav'),
    value: 'header-sidebar-nav',
  },
  {
    label: $t('preferences.mixedMenu'),
    value: 'mixed-nav',
  },
  {
    label: $t('preferences.fullContent'),
    value: 'full-content',
  },
]);
</script>

<template>
  <SelectItem v-model="modelValue" :items="layoutItems">
    {{ $t('preferences.layout') }}
  </SelectItem>
</template>

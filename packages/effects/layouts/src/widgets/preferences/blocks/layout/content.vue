<script setup lang="ts">
import type { SelectOption } from '@operon/types';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import { usePrefField } from '../pref-field';
import SelectItem from '../select-item.vue';

defineOptions({
  name: 'PreferenceLayoutContent',
});

const modelValue = usePrefField('app', 'contentCompact');

const contentItems = computed((): SelectOption[] => [
  {
    label: $t('preferences.wide'),
    value: 'wide',
  },
  {
    label: $t('preferences.compact'),
    value: 'compact',
  },
]);
</script>

<template>
  <SelectItem v-model="modelValue" :items="contentItems">
    {{ $t('preferences.content') }}
  </SelectItem>
</template>

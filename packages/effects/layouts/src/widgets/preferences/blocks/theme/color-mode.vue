<script setup lang="ts">
import { $t } from '@operon/locales';

import { usePrefField } from '../pref-field';
import SwitchItem from '../switch-item.vue';

defineOptions({
  name: 'PreferenceColorMode',
});

const appColorWeakMode = usePrefField('app', 'colorWeakMode');
const appColorGrayMode = usePrefField('app', 'colorGrayMode');
</script>

<template>
  <SwitchItem v-model="appColorWeakMode">
    {{ $t('preferences.theme.weakMode') }}
  </SwitchItem>
  <SwitchItem v-model="appColorGrayMode">
    {{ $t('preferences.theme.grayMode') }}
  </SwitchItem>
</template>

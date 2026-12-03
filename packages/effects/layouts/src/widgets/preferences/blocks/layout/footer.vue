<script setup lang="ts">
import { $t } from '@operon/locales';

import { usePrefField } from '../pref-field';
import SwitchItem from '../switch-item.vue';

const footerEnable = usePrefField('footer', 'enable');
const footerFixed = usePrefField('footer', 'fixed');
</script>

<template>
  <SwitchItem v-model="footerEnable">
    {{ $t('preferences.footer.visible') }}
  </SwitchItem>
  <SwitchItem v-model="footerFixed" :disabled="!footerEnable">
    {{ $t('preferences.footer.fixed') }}
  </SwitchItem>
</template>

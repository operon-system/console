<script setup lang="ts">
import type { LanguageOption } from '@operon/constants';
import type { SupportedLanguagesType } from '@operon/locales';

import { onMounted, onUnmounted, ref } from 'vue';

import { onSupportLanguagesChange } from '@operon/constants';
import { $t, loadLocaleMessages } from '@operon/locales';
import { preferences, updatePreferences } from '@operon/preferences';
import { useTimezoneStore } from '@operon/stores';

import InputItem from '../input-item.vue';
import { usePrefField } from '../pref-field';
import SelectItem from '../select-item.vue';
import SwitchItem from '../switch-item.vue';

defineOptions({
  name: 'PreferenceGeneralConfig',
});

const appLocale = usePrefField('app', 'locale');
const appTimezone = usePrefField('app', 'timezone');
const appDynamicTitle = usePrefField('app', 'dynamicTitle');
const appWatermark = usePrefField('app', 'watermark');
const appWatermarkContent = usePrefField('app', 'watermarkContent');
const appEnableCheckUpdates = usePrefField('app', 'enableCheckUpdates');
const appEnableCopyPreferences = usePrefField('app', 'enableCopyPreferences');

const timezoneStore = useTimezoneStore();

const languageList = ref<LanguageOption[]>([]);
const unsubscribe = onSupportLanguagesChange((langs) => {
  languageList.value = [...langs];
});
onUnmounted(unsubscribe);

const timezoneOptionsRef = ref<
  {
    label: string;
    value: string;
  }[]
>([]);

async function handleLocaleChange(val: string | undefined) {
  if (!val) return;
  const locale = val as SupportedLanguagesType;
  appLocale.value = locale;
  await loadLocaleMessages(locale);
}

async function handleTimezoneChange(val: string | undefined) {
  if (!val) return;
  appTimezone.value = val;
  timezoneStore.setTimezone(val);
  updatePreferences({
    app: {
      timezone: val,
    },
  });
}

onMounted(async () => {
  timezoneOptionsRef.value = await timezoneStore.getTimezoneOptions();
});
</script>

<template>
  <SelectItem
    :model-value="appLocale || preferences.app.locale"
    :items="languageList"
    @update:model-value="handleLocaleChange"
  >
    {{ $t('preferences.language') }}
  </SelectItem>
  <SelectItem
    :model-value="appTimezone || preferences.app.timezone"
    :items="timezoneOptionsRef"
    @update:model-value="handleTimezoneChange"
  >
    {{ $t('preferences.timezone') }}
  </SelectItem>
  <SwitchItem v-model="appDynamicTitle">
    {{ $t('preferences.dynamicTitle') }}
  </SwitchItem>
  <SwitchItem
    v-model="appWatermark"
    @update:model-value="
      (val) => {
        if (!val) appWatermarkContent = '';
      }
    "
  >
    {{ $t('preferences.watermark') }}
  </SwitchItem>
  <InputItem
    v-if="appWatermark"
    v-model="appWatermarkContent"
    :placeholder="$t('preferences.watermarkContent')"
  >
    {{ $t('preferences.watermarkContent') }}
  </InputItem>
  <SwitchItem v-model="appEnableCheckUpdates">
    {{ $t('preferences.checkUpdates') }}
  </SwitchItem>
  <SwitchItem v-model="appEnableCopyPreferences">
    {{ $t('preferences.enableCopyPreferences') }}
  </SwitchItem>
</template>

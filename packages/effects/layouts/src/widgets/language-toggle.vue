<script setup lang="ts">
import type { LanguageOption } from '@operon/constants';
import type { SupportedLanguagesType } from '@operon/locales';

import { computed, onUnmounted, ref, useAttrs } from 'vue';

import { onSupportLanguagesChange } from '@operon/constants';
import { $t, loadLocaleMessages } from '@operon/locales';
import { preferences, updatePreferences } from '@operon/preferences';

import { OperonLanguageToggle } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

defineOptions({
  name: 'LanguageToggle',
  inheritAttrs: false,
});

const attrs = useAttrs();

const languageList = ref<LanguageOption[]>([]);
const unsubscribe = onSupportLanguagesChange((langs) => {
  languageList.value = [...langs];
});
onUnmounted(unsubscribe);

const options = computed(() =>
  languageList.value.map((item) => ({
    label: item.label,
    value: String(item.value),
  })),
);

async function handleUpdate(value: string | undefined) {
  if (!value) return;
  const locale = value as SupportedLanguagesType;
  updatePreferences({
    app: {
      locale,
    },
  });
  await loadLocaleMessages(locale);
}
</script>

<template>
  <div :class="cn('inline-flex empty:hidden', attrs.class as string)">
    <OperonLanguageToggle
      :aria-label="$t('preferences.widget.languageToggle')"
      :model-value="preferences.app.locale"
      :options="options"
      :title="$t('preferences.widget.languageToggle')"
      trigger-size="icon"
      trigger-variant="ghost"
      @update:model-value="handleUpdate"
    />
  </div>
</template>

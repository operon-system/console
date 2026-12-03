<script setup lang="ts">
import { computed } from 'vue';

import { $t } from '@operon/locales';
import { isWindowsOs } from '@operon/utils';

import { Kbd } from '@operon-core/shadcn-ui';

import { usePrefField } from '../pref-field';
import SwitchItem from '../switch-item.vue';

defineOptions({
  name: 'PreferenceShortcutKeys',
});

const shortcutKeysEnable = usePrefField('shortcutKeys', 'enable');
const shortcutKeysGlobalSearch = usePrefField('shortcutKeys', 'globalSearch');
const shortcutKeysLogout = usePrefField('shortcutKeys', 'globalLogout');
const shortcutKeysLockScreen = usePrefField('shortcutKeys', 'globalLockScreen');
const shortcutKeysEscape = usePrefField('shortcutKeys', 'globalEscape');

const altView = computed(() => (isWindowsOs() ? 'Alt' : '⌥'));
</script>

<template>
  <SwitchItem v-model="shortcutKeysEnable">
    {{ $t('preferences.shortcutKeys.title') }}
  </SwitchItem>
  <SwitchItem
    v-model="shortcutKeysGlobalSearch"
    :disabled="!shortcutKeysEnable"
  >
    {{ $t('preferences.shortcutKeys.search') }}
    <template #shortcut>
      {{ isWindowsOs() ? 'Ctrl' : '⌘' }}
      <Kbd>K</Kbd>
    </template>
  </SwitchItem>
  <SwitchItem v-model="shortcutKeysLogout" :disabled="!shortcutKeysEnable">
    {{ $t('preferences.shortcutKeys.logout') }}
    <template #shortcut> {{ altView }} Q </template>
  </SwitchItem>
  <SwitchItem v-model="shortcutKeysLockScreen" :disabled="!shortcutKeysEnable">
    {{ $t('ui.widgets.lockScreen.title') }}
    <template #shortcut> {{ altView }} L </template>
  </SwitchItem>
  <SwitchItem v-model="shortcutKeysEscape" :disabled="!shortcutKeysEnable">
    {{ $t('preferences.shortcutKeys.escape') }}
    <template #shortcut> Esc </template>
  </SwitchItem>
</template>

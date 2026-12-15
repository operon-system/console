<script setup lang="ts">
import type { WidgetPreferences } from '@operon/preferences';
import type {
  PreferencesButtonPositionType,
  SelectOption,
} from '@operon/types';

import { computed } from 'vue';

import { $t } from '@operon/locales';
import { preferences, updatePreferences } from '@operon/preferences';

import DraggableList from '../draggable-list.vue';

defineOptions({
  name: 'PreferenceInterfaceControl',
});

const headerOnlyPositionItems = computed((): SelectOption[] => [
  { label: $t('preferences.widget.headerLeft'), value: 'header-left' },
  { label: $t('preferences.widget.headerRight'), value: 'header-right' },
  { label: $t('common.notShow'), value: 'none' },
]);

const buttonPositionItems = computed((): SelectOption[] => [
  { label: $t('preferences.widget.sidebarHeader'), value: 'sidebar-header' },
  { label: $t('preferences.widget.headerLeft'), value: 'header-left' },
  { label: $t('preferences.widget.headerRight'), value: 'header-right' },
  { label: $t('preferences.widget.userDropdown'), value: 'user-dropdown' },
  { label: $t('common.notShow'), value: 'none' },
]);

const headerAndDropdownPositionItems = computed((): SelectOption[] => [
  { label: $t('preferences.widget.headerLeft'), value: 'header-left' },
  { label: $t('preferences.widget.headerRight'), value: 'header-right' },
  { label: $t('preferences.widget.userDropdown'), value: 'user-dropdown' },
  { label: $t('common.notShow'), value: 'none' },
]);

const sidebarAndHeaderOnlyKeys = new Set([
  'logo',
  'sidebarToggle',
  'workspaceSelector',
]);

const headerOnlyKeys = new Set(['breadcrumb', 'gatewayStatus', 'userDropdown']);

const sidebarHeaderOnlyPositionItems = computed((): SelectOption[] => [
  { label: $t('preferences.widget.sidebarHeader'), value: 'sidebar-header' },
  ...headerOnlyPositionItems.value,
]);

const labelMap: Record<string, string> = {
  breadcrumb: 'preferences.widget.breadcrumb',
  gatewayStatus: 'preferences.widget.gatewayStatus',
  fullscreen: 'preferences.widget.fullscreen',
  globalSearch: 'preferences.widget.globalSearch',
  languageToggle: 'preferences.widget.languageToggle',
  lockScreenBtn: 'ui.widgets.lockScreen.title',
  logo: 'preferences.widget.logo',
  logoutBtn: 'common.logout',
  notification: 'preferences.widget.notification',
  preferences: 'preferences.title',
  refresh: 'preferences.widget.refresh',
  sidebarToggle: 'preferences.widget.sidebarToggle',
  themeToggle: 'preferences.widget.themeToggle',
  timezone: 'preferences.widget.timezone',
  userDropdown: 'preferences.widget.userDropdown',
  workspaceSelector: 'preferences.widget.workspaceSelector',
};

const WIDGET_POSITION_FIELD_MAP = {
  breadcrumb: 'breadcrumbButtonPosition',
  gatewayStatus: 'gatewayStatusButtonPosition',
  fullscreen: 'fullscreenButtonPosition',
  globalSearch: 'globalSearchButtonPosition',
  languageToggle: 'languageToggleButtonPosition',
  lockScreenBtn: 'lockScreenButtonPosition',
  logo: 'logoButtonPosition',
  logoutBtn: 'logoutButtonPosition',
  notification: 'notificationButtonPosition',
  refresh: 'refreshButtonPosition',
  sidebarToggle: 'sidebarToggleButtonPosition',
  themeToggle: 'themeToggleButtonPosition',
  timezone: 'timezoneButtonPosition',
  userDropdown: 'userDropdownButtonPosition',
  workspaceSelector: 'workspaceSelectorButtonPosition',
} as const satisfies Record<string, keyof WidgetPreferences>;

type MappedWidgetKey = keyof typeof WIDGET_POSITION_FIELD_MAP;

function resolvePositionItems(key: string) {
  if (key === 'preferences') return headerAndDropdownPositionItems.value;
  if (sidebarAndHeaderOnlyKeys.has(key))
    return sidebarHeaderOnlyPositionItems.value;
  if (headerOnlyKeys.has(key)) return headerOnlyPositionItems.value;
  return undefined;
}

function getPosition(key: string) {
  let raw = 'none';
  if (key === 'preferences') {
    raw = preferences.app.preferencesButtonPosition;
  } else if (key in WIDGET_POSITION_FIELD_MAP) {
    raw = preferences.widget[
      WIDGET_POSITION_FIELD_MAP[key as MappedWidgetKey]
    ] as string;
  }
  if (raw === 'header' || (key === 'preferences' && raw === 'auto')) {
    return 'header-right';
  }
  return raw || 'none';
}

const draggableItems = computed(() =>
  (preferences.widget.order ?? [])
    .filter((key) => key in labelMap)
    .map((key) => ({
      key,
      label: $t(labelMap[key] ?? key),
      position: getPosition(key),
      positionItems: resolvePositionItems(key),
    })),
);

function handleUpdateOrder(keys: string[]) {
  updatePreferences({ widget: { order: keys } });
}

function handleUpdatePosition(key: string, position: string) {
  if (key === 'preferences') {
    updatePreferences({
      app: {
        preferencesButtonPosition: position as PreferencesButtonPositionType,
      },
    });
    return;
  }
  if (key in WIDGET_POSITION_FIELD_MAP) {
    const field = WIDGET_POSITION_FIELD_MAP[key as MappedWidgetKey];
    const widgetPatch: Partial<WidgetPreferences> = {
      [field]: position as any,
    };
    if (key === 'sidebarToggle') {
      widgetPatch.sidebarToggle = position !== 'none';
    }
    updatePreferences({ widget: widgetPatch });
  }
}
</script>

<template>
  <DraggableList
    :items="draggableItems"
    :position-items="buttonPositionItems"
    @update-order="handleUpdateOrder"
    @update-position="handleUpdatePosition"
  />
</template>

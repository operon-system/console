<script setup lang="ts">
import type { LayoutType } from '@operon/types';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import NumberFieldItem from '../number-field-item.vue';
import { usePrefField } from '../pref-field';
import SwitchItem from '../switch-item.vue';

const props = defineProps<{ currentLayout?: LayoutType; disabled: boolean }>();

const isSidebarNavMode = computed(() => props.currentLayout === 'sidebar-nav');
const isSidebarEnableDisabled = computed(
  () => props.disabled || isSidebarNavMode.value,
);

const sidebarEnable = usePrefField('sidebar', 'enable');
const sidebarWidth = usePrefField('sidebar', 'width');
const sidebarCollapsedShowTitle = usePrefField('sidebar', 'collapsedShowTitle');
const sidebarAutoActivateChild = usePrefField('sidebar', 'autoActivateChild');
const sidebarDraggable = usePrefField('sidebar', 'draggable');
const sidebarCollapsed = usePrefField('sidebar', 'collapsed');
const sidebarShowIcon = usePrefField('sidebar', 'showIcon');
const sidebarExpandOnHover = usePrefField('sidebar', 'expandOnHover');
const widgetSidebarToggle = usePrefField('widget', 'sidebarToggle');
const widgetSidebarTogglePos = usePrefField(
  'widget',
  'sidebarToggleButtonPosition',
);

const sidebarToggleEnabled = computed({
  get: () =>
    Boolean(widgetSidebarToggle.value) &&
    widgetSidebarTogglePos.value !== 'none',
  set: (value: boolean) => {
    widgetSidebarToggle.value = value;
    if (!value) {
      widgetSidebarTogglePos.value = 'none';
    } else if (
      !widgetSidebarTogglePos.value ||
      widgetSidebarTogglePos.value === 'none'
    ) {
      widgetSidebarTogglePos.value = 'header-left';
    }
  },
});
</script>

<template>
  <SwitchItem
    v-model="sidebarEnable"
    :disabled="isSidebarEnableDisabled"
    :tip="isSidebarNavMode ? $t('preferences.sidebar.visibleDisabledTip') : ''"
  >
    {{ $t('preferences.sidebar.visible') }}
  </SwitchItem>
  <SwitchItem v-model="sidebarDraggable" :disabled="!sidebarEnable || disabled">
    {{ $t('preferences.sidebar.draggable') }}
  </SwitchItem>
  <SwitchItem v-model="sidebarCollapsed" :disabled="!sidebarEnable || disabled">
    {{ $t('preferences.sidebar.collapsed') }}
  </SwitchItem>
  <SwitchItem
    v-model="sidebarExpandOnHover"
    :disabled="!sidebarEnable || disabled || !sidebarCollapsed"
    :tip="$t('preferences.sidebar.expandOnHoverTip')"
  >
    {{ $t('preferences.sidebar.expandOnHover') }}
  </SwitchItem>
  <SwitchItem
    v-model="sidebarCollapsedShowTitle"
    :disabled="!sidebarEnable || disabled || !sidebarCollapsed"
  >
    {{ $t('preferences.sidebar.collapsedShowTitle') }}
  </SwitchItem>
  <SwitchItem v-model="sidebarShowIcon" :disabled="!sidebarEnable || disabled">
    {{ $t('preferences.sidebar.showIcon') }}
  </SwitchItem>
  <SwitchItem
    v-model="sidebarAutoActivateChild"
    :disabled="!sidebarEnable || currentLayout !== 'mixed-nav' || disabled"
    :tip="$t('preferences.sidebar.autoActivateChildTip')"
  >
    {{ $t('preferences.sidebar.autoActivateChild') }}
  </SwitchItem>
  <SwitchItem v-model="sidebarToggleEnabled" :disabled="disabled">
    {{ $t('preferences.widget.sidebarToggle') }}
  </SwitchItem>
  <NumberFieldItem
    v-model="sidebarWidth"
    :disabled="!sidebarEnable || disabled"
    :max="320"
    :min="160"
    :step="10"
  >
    {{ $t('preferences.sidebar.width') }}
  </NumberFieldItem>
</template>

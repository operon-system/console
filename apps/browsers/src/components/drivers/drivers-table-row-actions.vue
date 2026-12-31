<script setup lang="ts">
import type { DriverReleaseItem } from '../../api/browsers';

import { computed } from 'vue';

import { TableRowActions } from '@operon/common-ui';

import { $t } from '../../locales';
import { createDriverRowActionGroups } from './columns';

export interface DriverRowCallbacks {
  onInstall: (version: string) => void;
  onSelect: (version: string) => void;
  onUninstall: (version: string) => void;
}

const props = defineProps<{
  actions: DriverRowCallbacks;
  busy: boolean;
  driver: DriverReleaseItem;
  hasRunningSessions: boolean;
  installing: boolean;
}>();

const actionGroups = computed(() =>
  createDriverRowActionGroups(props.driver, props.actions, {
    busy: props.busy,
    hasRunningSessions: props.hasRunningSessions,
    installing: props.installing,
  }),
);
</script>

<template>
  <TableRowActions
    :busy="busy"
    :groups="actionGroups"
    :trigger-label="$t('common.actions')"
    justify="end"
  />
</template>

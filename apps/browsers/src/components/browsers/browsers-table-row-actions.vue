<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserActionsExecutor } from '../../composables/use-browser-actions';

import { TableRowActions } from '@operon/common-ui';

import { createBrowserSingleActionGroups } from './browser-actions';
import ProfileRunButton from './profile-run-button.vue';

const props = defineProps<{
  actions: BrowserActionsExecutor;
  mutating: boolean;
  profile: BrowserProfileRecord;
}>();

function resolveActionGroups() {
  return createBrowserSingleActionGroups(props.profile, props.actions, {
    mutating: props.mutating,
    surface: 'row',
  });
}
</script>

<template>
  <TableRowActions :resolve-groups="resolveActionGroups" justify="end">
    <template #leading>
      <ProfileRunButton
        :actions="actions"
        :mutating="mutating"
        :profile="profile"
        button-class="shadow-none"
      />
    </template>
  </TableRowActions>
</template>

<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserActionsExecutor } from '../../composables/use-browser-actions';

import { computed } from 'vue';

import { TableRowActions } from '@operon/common-ui';

import { MoreHorizontal } from '@lucide/vue';

import { useBrowserActions } from '../../composables/use-browser-actions';
import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';
import { createBrowserSingleActionGroups } from './browser-actions';
import ProfileRunButton from './profile-run-button.vue';

defineOptions({ name: 'ProfileSheetActions' });

const props = defineProps<{
  actions?: BrowserActionsExecutor;
  profile: BrowserProfileRecord;
}>();

const emit = defineEmits<{
  cliCommand: [profile: BrowserProfileRecord];
  cookies: [profile: BrowserProfileRecord];
  delete: [profile: BrowserProfileRecord];
}>();

const store = useBrowsersStore();

const browserActions =
  props.actions ??
  useBrowserActions({
    onCliCommand: ([p]) => {
      if (p) emit('cliCommand', p);
    },
    onCookies: (p) => emit('cookies', p),
    onDelete: ([p]) => {
      if (p) emit('delete', p);
    },
  });

const isMutating = computed(() => store.isMutating(props.profile.id));

const actionGroups = computed(() =>
  createBrowserSingleActionGroups(props.profile, browserActions, {
    mutating: isMutating.value,
    surface: 'sheet',
  }),
);
</script>

<template>
  <TableRowActions
    align="start"
    side="top"
    :groups="actionGroups"
    trigger-class="h-8 gap-1.5 px-2.5 text-xs"
    :trigger-label="$t('common.more')"
    trigger-size="sm"
    trigger-test-id="profile-sheet-more-btn"
    trigger-variant="outline"
  >
    <template #trigger-content>
      <MoreHorizontal class="size-3.5" />
      <span>{{ $t('common.more') }}</span>
    </template>
  </TableRowActions>

  <ProfileRunButton
    :actions="browserActions"
    :mutating="isMutating"
    :profile="profile"
    size="sm"
    button-class="h-8 px-3 text-xs"
    test-id="profile-sheet-run-btn"
  />
</template>

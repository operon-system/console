<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';

import { SchemaSheet, useAsyncAction } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { toast } from '@operon-core/shadcn-ui';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';
import { createBrowserDetailSchema } from './browser-detail-schema';

defineOptions({ name: 'BrowserDetailSheet' });

const props = defineProps<{
  profile: BrowserProfileRecord | null;
}>();

const emit = defineEmits<{
  edit: [profile: BrowserProfileRecord];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const store = useBrowsersStore();

const { execute: executeAction } = useAsyncAction();
const { execute: executeMove, isLoading: moving } = useAsyncAction();
const { execute: executeSaveExts, isLoading: savingExts } = useAsyncAction();

const schema = createBrowserDetailSchema({
  getDetailLoading: () => store.detailLoading,
  getMoving: () => moving.value,
  getMutating: (id) => store.isMutating(id),
  getSavingExts: () => savingExts.value,
  getWorkspaces: () => kernel.workspace.items,
  onClone: async (profile) => {
    await executeAction(() => store.cloneProfile(profile.id), {
      errorFallback: $t('browsers.browser_action_failed'),
      success: (cloned) =>
        $t('browsers.cloned_success', { name: cloned.name }),
      tracking: { action: 'cloneProfile', view: 'BrowserDetailSheet' },
    });
  },
  onCopy: () => toast.success($t('common.copied')),
  onEdit: (profile) => emit('edit', profile),
  onMoveWorkspace: async (profile, workspaceId) => {
    if (!workspaceId || workspaceId === profile.workspaceId) return;
    await executeMove(
      () => store.moveProfileToWorkspace(profile.id, workspaceId),
      {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.moved_success'),
        tracking: { action: 'moveWorkspace', view: 'BrowserDetailSheet' },
      },
    );
  },
  onSaveExtensions: async (profile, extensions) => {
    await executeSaveExts(
      () => store.updateExtensions(profile.id, extensions),
      {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.updated_success', { name: profile.name }),
        tracking: { action: 'updateExtensions', view: 'BrowserDetailSheet' },
      },
    );
  },
  onSetDefault: async (profile) => {
    await executeAction(() => store.makeDefaultProfile(profile.id), {
      errorFallback: $t('browsers.browser_action_failed'),
      success: $t('browsers.default_set_success', { name: profile.name }),
      tracking: { action: 'setDefault', view: 'BrowserDetailSheet' },
    });
  },
  onToggleRun: async (profile) => {
    await (profile.isOnline
      ? executeAction(() => store.stopProfile(profile.id), {
          errorFallback: $t('browsers.browser_action_failed'),
          success: $t('browsers.browser_stopped_profile', {
            name: profile.name,
          }),
          tracking: { action: 'stopProfile', view: 'BrowserDetailSheet' },
        })
      : executeAction(() => store.launchProfile(profile.id), {
          errorFallback: $t('browsers.browser_action_failed'),
          success: $t('browsers.browser_started_profile', {
            name: profile.name,
          }),
          tracking: { action: 'launchProfile', view: 'BrowserDetailSheet' },
        }));
  },
});
</script>

<template>
  <SchemaSheet
    v-model:open="open"
    mode="view"
    :close-label="$t('common.close')"
    :record="props.profile"
    :schema="schema"
    @copied="toast.success($t('common.copied'))"
  />
</template>
